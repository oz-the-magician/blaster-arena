// Watches how long frames take and decides when the picture has to get cheaper or may get sharper again.
// Pure logic without a renderer: frame() returns null (nothing to do), { ratio } (new render resolution) or
// { simplify: true } (the lowest resolution was not enough: switch the heavy effects off).
//   slow / fast — average frame time (s) of a window above / below which the resolution goes down / up;
//   wait — seconds without a change before the resolution may go up again; backoff — a step up that turned out
//   too much for this computer makes the next try wait this many times longer (no endless up and down).
export function createFrameWatch({ min, max, slow, fast = 1 / 57, step = 0.25, wait = 5, backoff = 1 }) {
  let sum = 0,
    count = 0,
    changed = 0,
    raised = -Infinity;
  return {
    frame(dt, now, ratio, canSimplify = false) {
      sum += dt;
      count++;
      if (sum < 1.5) return null;
      const average = sum / count;
      sum = count = 0;
      if (average > slow) {
        if (ratio > min) {
          if (now - raised < 15) wait = Math.min(300, wait * backoff);
          raised = -Infinity;
          changed = now;
          return { ratio: Math.max(min, ratio - step) };
        }
        if (!canSimplify) return null;
        changed = now;
        return { simplify: true };
      }
      if (average < fast && ratio < max && now - changed > wait) {
        changed = raised = now;
        return { ratio: Math.min(max, ratio + step) };
      }
      return null;
    },
  };
}
