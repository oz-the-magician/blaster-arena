// Keeps one broken part from freezing the whole game. Every optional system of a frame runs through run():
// an exception skips that system for the frame; after `limit` failures in a row it is switched off until the
// next round (onOff tidies up so that a wave can still be finished). item() does the same for one member of a
// list (a bot): only the broken one is given up, the others go on. Errors are kept in `log` and in the console.
export function createGuard({ limit = 5, keep = 20 } = {}) {
  const systems = new Map(),
    log = [];
  let items = new WeakMap();
  function report(name, error) {
    const text = String(error?.message || error),
      known = log.find((l) => l.name === name && l.text === text);
    if (known) return void known.count++;
    log.push({ name, text, count: 1 });
    if (log.length > keep) log.shift();
    console.error("[" + name + "]", error);
  }
  return {
    log,
    report,
    run(name, fn, onOff) {
      const s = systems.get(name) || { fails: 0, off: false };
      if (s.off) return false;
      try {
        fn();
        s.fails = 0;
        return true;
      } catch (e) {
        systems.set(name, s);
        report(name, e);
        if (++s.fails < limit) return false;
        s.off = true;
        try {
          onOff?.();
        } catch (e2) {
          report(name + " off", e2);
        }
        return false;
      }
    },
    item(name, item, fn, onBroken) {
      try {
        fn();
        items.delete(item);
        return true;
      } catch (e) {
        report(name, e);
        const fails = (items.get(item) || 0) + 1;
        items.set(item, fails);
        if (fails >= limit) onBroken(item);
        return false;
      }
    },
    isOff: (name) => !!systems.get(name)?.off,
    reset() {
      systems.clear();
      items = new WeakMap();
    },
  };
}
