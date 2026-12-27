// Module hooks for the headless game: the real dist/game.js is imported untouched; only the two things that
// need a browser (WebGL and model download) are swapped. Nothing here depends on the text of game.js.
const GAME = new URL("../../dist/", import.meta.url).href,
  HERE = new URL("./", import.meta.url).href;
export async function resolve(specifier, context, next) {
  if (specifier === "three") return { url: HERE + "three-headless.mjs", shortCircuit: true };
  if (/(^|\/)GLTFLoader\.js$/.test(specifier) && context.parentURL?.startsWith(GAME))
    return { url: HERE + "loader-headless.mjs", shortCircuit: true };
  return next(specifier, context);
}
