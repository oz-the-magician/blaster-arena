// The deep geometry checks (generated-runtime.mjs: stairs, pads, spawns, routes) on the arena types that
// `npm test` does not cover, plus the layouts known to be broken today ("todo": reported, not failing the run).
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const script = fileURLToPath(new URL("./generated-runtime.mjs", import.meta.url));
const check = (seed, type) =>
  new Promise((resolve) => {
    let out = "";
    const p = spawn(process.execPath, [script, seed, type]);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => resolve(code === 0 ? "ok" : out.match(/^Error: .*/m)?.[0].slice(0, 160) || "failed"));
  });
for (const [seed, type] of [["qa-1", "islands"], ["qa-1", "maze"], ["snip-3", "snipers"], ["amph-qa", "amphitheatre"]])
  test(`${type} (${seed})`, { timeout: 90000 }, async () => assert.equal(await check(seed, type), "ok"));
for (const [seed, type, todo] of [
  ["snip-1", "snipers", "a jump pad is missing"],
  ["snip-2", "snipers", "a jump pad touches scenery"],
  ["qa-1", "amphitheatre", "the player sticks on the edge of the top stand"],
])
  test(`known: ${type} (${seed})`, { todo, timeout: 90000 }, async () => assert.equal(await check(seed, type), "ok"));
