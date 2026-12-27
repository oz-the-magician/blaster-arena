// The picture gets cheaper on a slow computer, sharper again on a fast one, and does not jump back and forth.
import test from "node:test";
import assert from "node:assert/strict";
import { createFrameWatch } from "../dist/engine/frame-watch.js";
const desktop = () => createFrameWatch({ min: 1.04, max: 1.6, slow: 1 / 52, backoff: 4 });
// plays `seconds` on a computer whose frame time depends on the resolution and the quality
function play(watch, seconds, frameTime, { ratio = 1.6, chosen = false, now = 0 } = {}) {
  let quality = "high", changes = [];
  for (const end = now + seconds; now < end; ) {
    const dt = frameTime(ratio, quality);
    now += dt;
    const a = watch.frame(Math.min(dt, 0.05), now, ratio, !chosen && quality === "high");
    if (a?.simplify) quality = "medium";
    if (a?.ratio) ratio = a.ratio;
    if (a) changes.push(now);
  }
  return { ratio, quality, changes, now };
}
test("a fast computer keeps the full picture", () => {
  const r = play(desktop(), 60, () => 1 / 60);
  assert.deepEqual([r.ratio, r.quality, r.changes.length], [1.6, "high", 0]);
});
test("one long hitch changes nothing", () => {
  let n = 0;
  assert.equal(play(desktop(), 30, () => (n++ % 600 === 5 ? 0.9 : 1 / 60)).changes.length, 0);
});
test("a slightly slow computer only loses some sharpness and does not flicker between resolutions", () => {
  const r = play(desktop(), 600, (ratio) => (ratio > 1.4 ? 1 / 45 : 1 / 60));
  assert.equal(r.quality, "high");
  assert.ok(r.changes.length < 14, "changes: " + r.changes.length);
});
test("a slow computer goes down to medium, then gets its sharpness back", () => {
  const r = play(desktop(), 60, (ratio, q) => (q === "high" ? 1 / 40 : 1 / 60));
  assert.deepEqual([r.ratio, r.quality], [1.6, "medium"]);
});
test("a quality picked by the player is never changed", () => {
  const r = play(desktop(), 60, () => 1 / 30, { chosen: true });
  assert.deepEqual([r.ratio, r.quality], [1.04, "high"]);
});
