// co-op transport (?net=local): two endpoints of one room see each other and exchange typed messages
import test from "node:test";
import assert from "node:assert/strict";
globalThis.performance ??= { now: () => Date.now() };
const { connectRoom, newRoomCode } = await import("../dist/net.js");

test("room code", () => assert.match(newRoomCode(), /^[A-Z2-9]{6}$/));

test("local room: join, messages both ways, direct message, leave", async () => {
  const room = "T" + Date.now(),
    host = await connectRoom(room, "local"),
    guest = await connectRoom(room, "local"),
    got = { host: [], guest: [] };
  const joined = new Promise((r) => host.onJoin(r));
  host.on("hit", (d, from) => got.host.push([d, from]));
  guest.on("b", (d) => got.guest.push(d));
  assert.equal(await joined, guest.selfId);
  guest.send("hit", { i: 3, d: 30 });
  host.send("b", [{ i: 3, h: 37 }], guest.selfId);
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(got.host, [[{ i: 3, d: 30 }, guest.selfId]]);
  assert.deepEqual(got.guest, [[{ i: 3, h: 37 }]]);
  assert.equal(host.stats.hit, 1);
  host.leave();
  guest.leave();
});
