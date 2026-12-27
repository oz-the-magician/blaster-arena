// One broken part must not take the game down with it
import test from "node:test";
import assert from "node:assert/strict";
import { createGuard } from "../dist/engine/guard.js";
import { launch } from "./harness/game.mjs";

test("guard: a system is skipped, then switched off, then back after a reset", (t) => {
  t.mock.method(console, "error", () => {});
  const g = createGuard({ limit: 3 });
  let off = 0, runs = 0;
  const bad = () => { runs++; throw new Error("x"); };
  for (let i = 0; i < 6; i++) g.run("mines", bad, () => off++);
  assert.deepEqual([runs, off, g.isOff("mines"), g.log[0].count], [3, 1, true, 3]);
  g.reset();
  assert.equal(g.run("mines", () => {}), true);
  // failures that are not in a row do not add up
  for (let i = 0; i < 9; i++) g.run("orbs", i % 2 ? () => {} : bad);
  assert.equal(g.isOff("orbs"), false);
});

const fight = async (what, check) => {
  const g = await launch({ seed: "guard", type: "ravine" }, 5);
  try {
    await g.start();
    await g.key("KeyP", true);
    await g.frames(60);
    await check(g, await g.state());
  } finally {
    await g.close();
  }
};
test("one broken bot leaves the fight, the others go on", { timeout: 60000 }, () =>
  fight("bot", async (g, before) => {
    await g.sabotage("bot");
    await g.frames(10);
    const s = await g.state();
    assert.equal(s.bots, before.bots - 1);
    assert.ok(s.active && s.errors.some((e) => e.name === "bot"));
    const n = s.errors.reduce((a, e) => a + e.count, 0);
    await g.frames(300);
    assert.equal((await g.state()).errors.reduce((a, e) => a + e.count, 0), n, "no further errors");
  }));
test("a failure of the core ends with an explanation and a way back, not with a frozen picture", { timeout: 60000 }, () =>
  fight("core", async (g) => {
    await g.sabotage("dash"); // written by the core of the frame
    await g.frames(100);
    assert.equal((await g.state()).active, false);
    assert.match(await g.text("menutext"), /ошибку/);
    await g.click("start");
    const q = new URL((await g.state()).assigned).searchParams;
    assert.deepEqual([q.get("seed"), q.get("type"), q.get("autostart")], ["guard", "ravine", "1"]);
  }));
