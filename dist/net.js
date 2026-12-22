// Co-op networking: a room shared by 2–4 browsers. On GitHub Pages peers meet through Trystero (WebRTC,
// signalling over public Nostr relays — no server of our own); ?net=local uses a BroadcastChannel between
// tabs of one browser (tests, offline). The game only sees: send(type, data), on(type, cb), onJoin, onLeave.
// Trystero 0.21.8 (MIT, github.com/dmotz/trystero) is vendored as dist/vendor/trystero.js.
const APP = "blaster-arena-coop-v1";
const randomId = () => Math.random().toString(36).slice(2, 10);

export function newRoomCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

function hub() {
  const handlers = {},
    stats = {},
    joins = [],
    leaves = [];
  return {
    handlers,
    stats,
    joins,
    leaves,
    on(type, cb) {
      (handlers[type] ||= []).push(cb);
    },
    onJoin(cb) {
      joins.push(cb);
    },
    onLeave(cb) {
      leaves.push(cb);
    },
    deliver(type, data, from) {
      stats[type] = (stats[type] || 0) + 1;
      for (const cb of handlers[type] || []) cb(data, from);
    },
  };
}

// tabs of one browser: hello every second, a peer that is silent for 15 s is gone
function localRoom(room) {
  const h = hub(),
    selfId = randomId(),
    ch = new BroadcastChannel("blaster-coop-" + room),
    seen = new Map();
  const post = (msg) => ch.postMessage({ ...msg, from: selfId });
  ch.onmessage = (e) => {
    const m = e.data;
    if (!m || m.from === selfId || (m.to && m.to !== selfId)) return;
    if (!seen.has(m.from)) {
      seen.set(m.from, performance.now());
      for (const cb of h.joins) cb(m.from);
      post({ t: "__hello", to: m.from });
    }
    seen.set(m.from, performance.now());
    if (m.t !== "__hello") h.deliver(m.t, m.d, m.from);
  };
  const timer = setInterval(() => {
    post({ t: "__hello" });
    const now = performance.now();
    for (const [id, t] of seen)
      if (now - t > 15000) {
        seen.delete(id);
        for (const cb of h.leaves) cb(id);
      }
  }, 1000);
  post({ t: "__hello" });
  return {
    selfId,
    kind: "local",
    stats: h.stats,
    on: h.on,
    onJoin: h.onJoin,
    onLeave: h.onLeave,
    send: (t, d, to) => post({ t, d, to }),
    peers: () => [...seen.keys()],
    leave() {
      clearInterval(timer);
      ch.close();
    },
  };
}

async function trysteroRoom(room) {
  const { joinRoom, selfId } = await import("./vendor/trystero.js"),
    h = hub(),
    r = joinRoom({ appId: APP }, room),
    [sendMsg, getMsg] = r.makeAction("msg");
  getMsg((m, from) => m && h.deliver(m.t, m.d, from));
  r.onPeerJoin((id) => h.joins.forEach((cb) => cb(id)));
  r.onPeerLeave((id) => h.leaves.forEach((cb) => cb(id)));
  return {
    selfId,
    kind: "p2p",
    stats: h.stats,
    on: h.on,
    onJoin: h.onJoin,
    onLeave: h.onLeave,
    send: (t, d, to) => sendMsg({ t, d }, to || null),
    peers: () => Object.keys(r.getPeers()),
    leave: () => r.leave(),
  };
}

export async function connectRoom(room, transport = "p2p") {
  return transport === "local" ? localRoom(room) : trysteroRoom(room);
}
