// One player: a worker thread with its own fake page and its own copy of the real game.
import { parentPort, workerData } from "node:worker_threads";
import { register } from "node:module";
const { search, random } = workerData,
  errors = [];
register("./hooks.mjs", import.meta.url);

// repeatable runs: every random number of the game comes from the test's seed
let s = random >>> 0;
Math.random = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ── page ──
const ctx2d = () =>
  new Proxy(
    { createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), measureText: () => ({ width: 10 }) },
    { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => ((o[k] = v), true) },
  );
const classes = () => ({ add() {}, remove() {}, toggle() {}, contains: () => false }),
  listeners = {},
  listen = (type, cb) => (listeners[type] ||= []).push(cb),
  fire = (type, e) => {
    for (const cb of listeners[type] || []) cb({ preventDefault() {}, repeat: false, target: elements.game, ...e });
  };
const element = (extra = {}) => ({
  textContent: "", innerHTML: "", value: "", hidden: false, disabled: false, style: {}, dataset: {},
  classList: classes(), addEventListener: listen, setAttribute() {}, blur() {}, remove() {},
  requestPointerLock() { document.pointerLockElement = this; }, ...extra,
});
const elements = {};
globalThis.document = {
  visibilityState: "visible", body: element({ append() {} }), addEventListener: listen, pointerLockElement: null,
  getElementById: (id) => (elements[id] ??= element()),
  querySelector: () => null, querySelectorAll: () => [],
  exitPointerLock() { this.pointerLockElement = null; },
  createElement: () => element({ append() {}, getContext: ctx2d }),
};
let frame = null;
Object.assign(globalThis, {
  window: globalThis, innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1, scrollX: 0, scrollY: 0, scrollTo() {},
  addEventListener: listen, dispatchEvent() {}, cancelAnimationFrame() {},
  requestAnimationFrame: (f) => ((frame = f), 1),
  ProgressEvent: class { constructor(t, d) { Object.assign(this, d); } },
  location: { search, href: "https://arena.test/" + search, assign(u) { this.assigned = u; } },
  history: { replaceState() {} },
  AudioContext: class {
    get currentTime() { return 0; }
    createOscillator() { return { frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => ({ connect() {} }), start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }; }
    state = "running";
    async resume() {}
  },
});
const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = String(v)), removeItem: (k) => delete store[k] };
const consoleError = console.error;
console.error = (...a) => errors.push(a.map((x) => x?.stack || String(x)).join(" "));
process.on("unhandledRejection", (e) => errors.push("unhandled: " + (e?.stack || e)));

const arena = () => globalThis.__arena;
const commands = {
  start: () => elements.start.onclick(),
  click: (id) => elements[id].onclick(),
  frames(n) {
    for (let i = 0; i < n; i++) {
      const f = frame;
      f();
    }
  },
  key: (code, down) => fire(down ? "keydown" : "keyup", { code }),
  mouse: (type, e) => fire(type, e),
  blur: () => fire("blur", {}),
  // the tab goes to the background: the browser stops asking for frames (the test stops calling frames())
  hide(hidden) {
    document.hidden = hidden;
    document.visibilityState = hidden ? "hidden" : "visible";
    fire("visibilitychange", {});
  },
  // breaks something on purpose, from the outside
  sabotage(what) {
    const bang = () => { throw new Error("sabotage: " + what); };
    if (what === "bot") {
      const me = arena().state.position;
      const bot = globalThis.__lastScene.children.find((c) => {
        let skinned = false;
        c.traverse((o) => (skinned ||= !!o.isSkinnedMesh));
        return skinned && Math.hypot(c.position.x - me[0], c.position.z - me[2]) > 1;
      });
      bot.position.clone = bang;
    } else Object.defineProperty(document.getElementById(what), "textContent", { get: () => "", set: bang });
  },
  text: (id) => elements[id]?.textContent || elements[id]?.innerHTML || "",
  state() {
    const s = JSON.parse(JSON.stringify(arena().state));
    return { ...s, assigned: location.assigned, status: elements.coopstatus?.textContent, loading: elements.loading?.textContent };
  },
  // turns the camera of the rear view so that the player looks at a point, like a mouse would
  look(x, y, z) {
    const s = arena().state, [px, py, pz] = s.position, dx = x - px, dz = z - pz;
    const turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - s.viewYaw), Math.cos(Math.atan2(dx, dz) - s.viewYaw));
    const pitch = Math.atan2(y - py, Math.hypot(dx, dz));
    document.pointerLockElement = elements.game;
    fire("mousemove", { clientX: 720, clientY: 450, movementX: -turn / 0.003, movementY: -(pitch - s.viewPitch) / 0.002 });
  },
  // where every fixed mesh of the built arena stands: equal lists = equal arenas. Weapons on the ground are
  // left out (they are random for every player), and so are sizes (torch flames flicker).
  world() {
    const out = [],
      scene = globalThis.__lastScene,
      near = (a) => Math.round(a * 1000),
      drops = new Set(arena().state.drops.map((d) => near(d.position[0]) + ":" + near(d.position[2])));
    scene.updateMatrixWorld(true);
    const visit = (o) => {
      if (o.isGroup && drops.has(near(o.position.x) + ":" + near(o.position.z))) return;
      if (o.isMesh && !o.isSkinnedMesh) {
        const e = o.matrixWorld.elements;
        out.push([o.geometry.attributes.position?.count, o.count ?? 1, ...[12, 13, 14].map((i) => Math.round(e[i] * 100) / 100)].join(","));
      }
      o.children.forEach(visit);
    };
    visit(scene);
    return out.sort();
  },
  errors: () => errors,
};
parentPort.on("message", async ({ id, name, args }) => {
  try {
    parentPort.postMessage({ id, result: await commands[name](...args) });
  } catch (e) {
    parentPort.postMessage({ id, error: e?.stack || String(e) });
  }
});
try {
  await import("../../dist/game.js");
  for (let i = 0; !arena() && !errors.length && i < 1200; i++) await new Promise((r) => setTimeout(r, 25));
  if (!arena()) throw new Error("the game did not load: " + (errors[0] || elements.loading?.textContent));
  parentPort.postMessage({ ready: true });
} catch (e) {
  consoleError(e);
  parentPort.postMessage({ failed: e?.stack || String(e) });
}
