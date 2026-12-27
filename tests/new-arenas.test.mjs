// «Острова», «Лабиринт», «Снайперы»: plan checks for the three arena types that had none
import test from "node:test";
import assert from "node:assert/strict";
import { generateArena } from "../dist/generator/arenas.js";
const SEEDS = 100;

const reach = (start, next) => {
  const seen = new Set([start]);
  for (const id of seen) for (const n of next(id)) seen.add(n);
  return seen;
};

test("a seed always gives the same plan (the co-op invitation relies on it)", () => {
  for (const type of ["ravine", "fortresses", "hill", "amphitheatre", "islands", "maze", "snipers"])
    for (let i = 0; i < 10; i++)
      assert.equal(JSON.stringify(generateArena("same-" + i, type)), JSON.stringify(generateArena("same-" + i, type)), type);
});

test("islands: every island can be reached from every other one by pads", () => {
  for (let i = 0; i < SEEDS; i++) {
    const p = generateArena("isl-" + i, "islands"),
      islands = p.skyPlatforms.filter((s) => s.island),
      at = (q) => islands.find((s) => Math.abs(q.x - s.x) <= s.w / 2 && Math.abs(q.z - s.z) <= s.d / 2 && Math.abs(q.y - s.h) < 0.6)?.node,
      links = {};
    assert.equal(islands.length, 9);
    for (const pad of p.jumpPads.filter((j) => j.role === "transfer")) {
      const from = at(pad), to = at(pad.target);
      assert.ok(from && to && from !== to, `seed ${i}: a transfer pad must link two islands`);
      (links[from] ||= []).push(to);
    }
    for (const s of islands) assert.equal(reach(s.node, (id) => links[id] || []).size, 9, `seed ${i}: cut off from ${s.node}`);
    // whoever falls into the ditch has a way back up
    const back = p.jumpPads.filter((j) => j.role !== "transfer");
    assert.equal(back.length, p.rescue.length);
    for (const pad of back) assert.ok(at(pad.target), `seed ${i}: a rescue pad must land on an island`);
  }
});

test("maze: walls stay inside the arena, medkits and barrels too, the dais has stairs", () => {
  for (let i = 0; i < SEEDS; i++) {
    const p = generateArena("maze-" + i, "maze");
    assert.ok(p.breakWalls.length > 20);
    for (const [x0, z0, x1, z1, h] of p.breakWalls) {
      assert.ok([x0, z0, x1, z1].every((v) => Math.abs(v) <= p.limit), `seed ${i}: wall outside`);
      assert.ok(x0 === x1 || z0 === z1, `seed ${i}: crooked wall`);
      assert.ok(h > 0);
    }
    for (const [x, z] of [...p.medkits, ...p.barrels]) assert.ok(Math.abs(x) < p.limit && Math.abs(z) < p.limit);
    const dais = p.skyPlatforms.find((s) => s.node === "dais");
    assert.ok(p.ramps.some((r) => r.h === dais.h));
  }
});

test("snipers: 14 snipers, tower islands stand clear of each other", () => {
  for (let i = 0; i < SEEDS; i++) {
    const p = generateArena("snip-" + i, "snipers"), t = p.towerSpots;
    assert.equal(p.snipers, 14);
    assert.ok(t.length > 0 && t.length <= p.snipers);
    for (let a = 0; a < t.length; a++) {
      assert.ok(Math.abs(t[a].x) < p.limit && Math.abs(t[a].z) < p.limit);
      for (let b = a + 1; b < t.length; b++) assert.ok(Math.hypot(t[a].x - t[b].x, t[a].z - t[b].z) > 5, `seed ${i}: towers overlap`);
    }
  }
});
