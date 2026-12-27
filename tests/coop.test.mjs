// Two real games in one room (?net=local instead of the internet): a host and a guest.
import test from "node:test";
import assert from "node:assert/strict";
import { launch } from "./harness/game.mjs";
import { connectRoom } from "../dist/net.js";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let rooms = 0;

// host + guest + a silent listener that sees every message
async function room(type, seed = "coop") {
  const code = "QA" + process.pid + "X" + rooms++,
    q = { seed, type, room: code, net: "local" },
    net = await connectRoom(code, "local"),
    seen = { bots: [], hits: [], hello: [], host: null, guest: null };
  net.on("b", (d) => (seen.bots = d));
  net.on("hi", (d) => seen.hello.push(d));
  net.on("hit", (d) => seen.hits.push(d));
  net.on("p", (d) => (seen[d.host ? "host" : "guest"] = d));
  const [host, guest] = await Promise.all([launch(q, 11), launch({ ...q, join: "1" }, 22)]);
  const run = async (n) => {
    for (; n > 0; n -= 6) await Promise.all([host.frames(6), guest.frames(6)]), await pause(4);
  };
  await run(12);
  return { code, host, guest, net, seen, run, close: () => (net.leave(), Promise.all([host.close(), guest.close()])) };
}
async function until(what, r, check, frames = 3600) {
  for (let i = 0; i < frames; i += 30) {
    if (await check()) return;
    await r.run(30);
  }
  assert.fail("did not happen: " + what);
}

for (const type of ["ravine", "fortresses", "hill", "amphitheatre", "islands", "maze", "snipers"])
  test(`${type}: host and guest build the same arena`, { timeout: 60000 }, async () => {
    const r = await room(type);
    try {
      assert.deepEqual(await r.guest.world(), await r.host.world());
    } finally {
      await r.close();
    }
  });

test("they meet, share the bots, and the guest's shots kill on the host", { timeout: 170000 }, async () => {
  const r = await room("ravine"), { host, guest, seen } = r;
  try {
    await until("both see each other", r, async () => /ИГРОКОВ 2/.test((await host.state()).status) && /ХОСТ НА СВЯЗИ/.test((await guest.state()).status));
    await host.start();
    await guest.start();
    await host.key("KeyP", true);
    await until("the guest sees the host's bots", r, async () => {
      const [h, g] = [await host.state(), await guest.state()];
      return h.bots > 0 && h.bots === g.bots && h.wave === g.wave;
    });

    // positions travel both ways
    const before = seen.guest;
    await guest.key("KeyW", true);
    await r.run(60);
    await guest.key("KeyW", false);
    assert.ok(Math.hypot(seen.guest.x - before.x, seen.guest.z - before.z) > 1, "the host hears where the guest walks");

    // the guest turns to the nearest bot and fires until a hit is reported and somebody dies on the host
    let killed = false;
    for (let i = 0; i < 400 && !(killed && seen.hits.length); i++) {
      const [x, y, z] = (await guest.state()).position,
        ids = new Set(seen.bots.map((b) => b.i)),
        target = [...seen.bots].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      if (target) await guest.look(target.x, target.y + 0.1, target.z);
      await guest.mouse("mousedown", { button: 0 });
      await r.run(12);
      const alive = new Set(seen.bots.map((b) => b.i));
      killed ||= seen.hits.some((h) => ids.has(h.i) && !alive.has(h.i));
    }
    await guest.mouse("mouseup", { button: 0 });
    assert.ok(seen.hits.length, "the guest's hits are sent");
    assert.ok(killed, "a bot hit by the guest dies on the host");
    await until("both agree again on who is alive", r, async () => (await host.state()).bots === (await guest.state()).bots);
    assert.deepEqual([await host.errors(), await guest.errors()], [[], []]);
  } finally {
    await r.close();
  }
});

test("defeat of the host ends the fight for both", { timeout: 170000 }, async () => {
  const r = await room("ravine");
  try {
    await r.host.start();
    await r.guest.start();
    await until("the host loses", r, async () => (await r.host.state()).ended, 20000);
    await until("the guest gets the result", r, async () => (await r.guest.state()).ended, 120);
  } finally {
    await r.close();
  }
});

const place = (r) => JSON.stringify(r.seen.bots.map((b) => [b.i, b.x, b.z]));

test("the host clicks another window: the menu opens, the world keeps running, nobody hurts the host", { timeout: 60000 }, async () => {
  const r = await room("ravine");
  try {
    await r.host.start();
    await r.guest.start();
    await r.run(420); // the spawn shield is over
    await r.host.blur();
    await r.run(30);
    const before = place(r), hp = (await r.host.state()).hp;
    assert.ok((await r.host.state()).menuOpen);
    await r.host.key("KeyW", true); // keys do nothing in the menu
    const [x, , z] = (await r.host.state()).position;
    await r.run(600);
    const s = await r.host.state();
    assert.notEqual(place(r), before, "the bots move on");
    assert.ok(s.active && s.menuOpen && s.hp >= hp, "the host is safe in the menu");
    assert.ok(Math.hypot(s.position[0] - x, s.position[2] - z) < 1);
    await r.host.start();
    assert.ok(!(await r.host.state()).menuOpen, "back in the fight");
    assert.deepEqual([await r.host.errors(), await r.guest.errors()], [[], []]);
  } finally {
    await r.close();
  }
});

test("the host switches to another tab: the world keeps running without frames", { timeout: 60000 }, async () => {
  const r = await room("ravine");
  try {
    await r.host.start();
    await r.guest.start();
    await r.run(60);
    await r.host.hide(true);
    await r.guest.frames(6);
    const before = place(r);
    for (let i = 0; i < 40; i++) await r.guest.frames(3), await pause(50);
    assert.notEqual(place(r), before);
    await r.host.hide(false);
    await r.run(30);
    assert.deepEqual(await r.host.errors(), []);
  } finally {
    await r.close();
  }
});

test("players with an older version or another arena are told so", { timeout: 60000 }, async () => {
  const r = await room("ravine");
  let stranger;
  try {
    const { v, arena } = r.seen.hello[0];
    assert.ok(r.seen.hello.length >= 2 && r.seen.hello.every((d) => d.v === v));
    assert.match((await r.host.state()).status, /ИГРОКОВ 2/, "equal games see no warning");
    r.net.send("hi", { k: "character-male-a", w: 0 }); // what v186 sends
    await r.run(12);
    assert.match((await r.host.state()).status, /СТАРАЯ ВЕРСИЯ/);
    r.net.send("hi", { k: "character-male-a", w: 0, v, arena });
    await r.run(12);
    assert.doesNotMatch((await r.host.state()).status, /ВЕРСИЯ|АРЕНЫ/, "the warning goes away");
    stranger = await launch({ seed: "other", type: "ravine", room: r.code, net: "local", join: "1" }, 33);
    await stranger.frames(6);
    await r.run(12);
    assert.match((await r.host.state()).status, /АРЕНЫ НЕ СОВПАЛИ/);
    assert.match((await stranger.state()).status, /АРЕНЫ НЕ СОВПАЛИ/);
  } finally {
    await stranger?.close();
    await r.close();
  }
});
