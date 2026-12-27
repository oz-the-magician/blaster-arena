// A real fight on every arena: the untouched game runs headless, a scripted player walks, shoots, jumps and dashes.
import test from "node:test";
import assert from "node:assert/strict";
import { launch } from "./harness/game.mjs";
const KEYS = ["KeyW", "KeyA", "KeyS", "KeyD"];

for (const type of ["ravine", "fortresses", "hill", "amphitheatre", "islands", "maze", "snipers"])
  test(`${type}: 40 s of fighting, then defeat and the results buttons`, { timeout: 120000 }, async () => {
    const g = await launch({ seed: "battle", type }, 7);
    try {
      await g.start();
      let s = await g.state();
      const from = s.position;
      assert.equal(s.wave, 1);
      assert.ok(s.active && s.hp > 0);
      await g.key("KeyP", true); // immortal while the systems are being exercised
      let shots = 0, travelled = 0, bots = 0;
      for (let step = 0; step < 40; step++) {
        for (const k of KEYS) await g.key(k, k === KEYS[Math.floor(step / 3) % 4]);
        await g.key("ShiftLeft", step % 2 === 0);
        await g.key("Space", step % 5 === 0);
        await g.mouse("mousemove", { clientX: 720, clientY: 450, movementX: 160, movementY: 0 });
        await g.mouse("mousedown", { button: step % 7 === 6 ? 2 : 0 });
        await g.frames(60);
        await g.mouse("mouseup", { button: 0 });
        if (step % 6 === 5) await g.key("KeyR", true);
        s = await g.state();
        shots = Math.max(shots, s.projectiles);
        bots = Math.max(bots, s.bots);
        travelled = Math.max(travelled, Math.hypot(s.position[0] - from[0], s.position[2] - from[2]));
        assert.ok(s.position.every(Number.isFinite), "the player has a position");
        assert.ok(Math.max(Math.abs(s.position[0]), Math.abs(s.position[2])) < 115, "the player stays in the arena");
        assert.ok(s.active, "the fight goes on");
      }
      assert.ok(bots > 0, "enemies appeared");
      assert.ok(shots > 0, "something was fired");
      assert.ok(travelled > 3, "the player can walk");
      await g.key("KeyP", true); // mortal again: stand still until the bots win
      for (const k of [...KEYS, "ShiftLeft", "Space"]) await g.key(k, false);
      for (let i = 0; i < 240 && !s.ended; i++) await g.frames(60), (s = await g.state());
      assert.ok(s.ended && !s.active, "the bots can win");
      // the results screen: «ЕЩЁ РАЗ ЭТА АРЕНА» keeps the seed, the big button asks for a new arena
      const next = async (button) => (await g.click(button), new URL((await g.state()).assigned).searchParams);
      const again = await next("results-again"), fresh = await next("start");
      assert.deepEqual([again.get("seed"), again.get("type"), again.get("autostart")], ["battle", type, "1"]);
      assert.ok(fresh.get("seed") && fresh.get("seed") !== "battle" && fresh.get("autostart") === "1");
      assert.deepEqual(await g.errors(), []);
    } finally {
      await g.close();
    }
  });
