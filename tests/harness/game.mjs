// Starts the real game without a browser. Usage:
//   const g = await launch({ seed: "a", type: "maze" }); await g.start(); await g.frames(60); (await g.state()).hp
import { Worker } from "node:worker_threads";
export async function launch(params = {}, random = 1) {
  const search = "?" + new URLSearchParams(params),
    worker = new Worker(new URL("./worker.mjs", import.meta.url), { workerData: { search, random } }),
    waiting = new Map();
  let id = 0;
  await new Promise((resolve, reject) => {
    worker.on("message", (m) => {
      if (m.ready) return resolve();
      if (m.failed) return reject(new Error(m.failed));
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      m.error ? w.reject(new Error(m.error)) : w.resolve(m.result);
    });
    worker.on("error", (e) => {
      reject(e);
      for (const w of waiting.values()) w.reject(e);
    });
  });
  const call = (name) => (...args) =>
    new Promise((resolve, reject) => {
      waiting.set(++id, { resolve, reject });
      worker.postMessage({ id, name, args });
    });
  const api = { close: () => worker.terminate() };
  for (const n of ["start", "click", "frames", "key", "mouse", "blur", "hide", "sabotage", "text", "state", "look", "world", "errors"]) api[n] = call(n);
  return api;
}
