// What the sweep (scripts/sweep.mjs) puts into every page before the site's own script runs,
// and the checks it runs inside the page. Both are passed to the browser as functions, so
// they must not use anything from outside their own bodies.

/**
 * Installed with context.addInitScript. Reports unhandled rejections and error events through
 * the binding window.__sweepReport, and keeps count of what the site leaves behind:
 * - listeners on the window, the document, <html>, <body> and every media query list;
 * - the elements every IntersectionObserver, ResizeObserver and MutationObserver watches;
 * - the places in the code that ask for animation frames (from the stack), so a loop that
 *   keeps running after its screen is gone can be told apart.
 */
export function installProbe(theme) {
  const report = (kind, message) => {
    try {
      window.__sweepReport?.(kind, String(message));
    } catch {
      // the binding is gone while the page unloads
    }
  };
  addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    report('unhandled rejection', reason && reason.stack ? `${reason.message ?? reason}` : reason);
  });
  addEventListener('error', (event) => {
    if (event instanceof ErrorEvent) report('error event', event.message || event.error?.message || 'error');
  });

  // The theme of this run, set once for the tab (the theme menu changes it later).
  try {
    if (theme && !sessionStorage.getItem('sweep-theme')) {
      sessionStorage.setItem('sweep-theme', theme);
      localStorage.setItem('theme', theme);
    }
  } catch {
    // storage blocked
  }

  // ---------- listeners on long-lived targets ----------
  const listeners = new Map(); // target → Map("type|capture" → Set(listener))
  const isGlobal = (t) =>
    t === window ||
    t === document ||
    t === document.documentElement ||
    (document.body && t === document.body) ||
    (typeof MediaQueryList !== 'undefined' && t instanceof MediaQueryList);
  const nameOf = (t) =>
    t === window ? 'window' : t === document ? 'document' : t === document.documentElement ? 'html' : t === document.body ? 'body' : `media ${t.media}`;
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  const keyOf = (type, options) => `${type}|${typeof options === 'boolean' ? options : Boolean(options && options.capture)}`;
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    add.call(this, type, listener, options);
    if (!listener || !isGlobal(this)) return;
    // A listener that removes itself after one call cleans up after itself.
    if (options && typeof options === 'object' && options.once) return;
    const key = keyOf(type, options);
    let byKey = listeners.get(this);
    if (!byKey) listeners.set(this, (byKey = new Map()));
    let set = byKey.get(key);
    if (!set) byKey.set(key, (set = new Set()));
    set.add(listener);
    const signal = options && typeof options === 'object' ? options.signal : null;
    if (signal) add.call(signal, 'abort', () => set.delete(listener));
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    remove.call(this, type, listener, options);
    listeners.get(this)?.get(keyOf(type, options))?.delete(listener);
  };

  // ---------- observers ----------
  const observed = new Map(); // observer → { kind, targets: Set }
  for (const kind of ['IntersectionObserver', 'ResizeObserver', 'MutationObserver']) {
    const proto = window[kind]?.prototype;
    if (!proto) continue;
    const observe = proto.observe;
    const unobserve = proto.unobserve;
    const disconnect = proto.disconnect;
    proto.observe = function (target, options) {
      let entry = observed.get(this);
      if (!entry) observed.set(this, (entry = { kind, targets: new Set() }));
      entry.targets.add(target);
      return observe.call(this, target, options);
    };
    if (unobserve) {
      proto.unobserve = function (target) {
        observed.get(this)?.targets.delete(target);
        return unobserve.call(this, target);
      };
    }
    proto.disconnect = function () {
      observed.delete(this);
      return disconnect.call(this);
    };
  }

  // ---------- animation frames, by the place in the code that asks ----------
  const frameSites = new Map();
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = function (callback) {
    const stack = String(new Error().stack ?? '').split('\n');
    // The first line that is not this wrapper is the caller.
    const site = stack.find((line, i) => i > 0 && line.trim() && !line.includes('requestAnimationFrame') && !/^Error/.test(line)) ?? '?';
    const clean = site.replace(/^\s*at\s+/, '').replace(/\?[^:)]*/, '').trim();
    frameSites.set(clean, (frameSites.get(clean) ?? 0) + 1);
    return raf.call(window, callback);
  };

  window.__sweepLeaks = () => {
    const counts = {};
    for (const [target, byKey] of listeners) {
      for (const [key, set] of byKey) {
        if (set.size) counts[`${nameOf(target)} ${key.replace('|false', '').replace('|true', ' (capture)')}`] = set.size;
      }
    }
    const detached = {};
    let observers = 0;
    for (const { kind, targets } of observed.values()) {
      if (targets.size) observers++;
      for (const target of targets) {
        if (target.isConnected) continue;
        const label = `${kind} on ${target.nodeName.toLowerCase()}${target.className && typeof target.className === 'string' ? '.' + target.className.trim().split(/\s+/)[0] : ''}`;
        detached[label] = (detached[label] ?? 0) + 1;
      }
    }
    return { listeners: counts, detached, observers };
  };
  /** Starts counting animation frames afresh; returns the counts since the last call. */
  window.__sweepFrames = () => {
    const out = Object.fromEntries(frameSites);
    frameSites.clear();
    return out;
  };
}

/**
 * Controls a visitor can press that something else covers: the point in the middle of the
 * control belongs to another element. A floating layer (fixed or sticky: the bar over the
 * list) may cover what scrolls under it.
 */
export function coveredControls() {
  const out = [];
  const floating = (el) => {
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) {
      const position = getComputedStyle(a).position;
      if (position === 'fixed' || position === 'sticky') return true;
    }
    return false;
  };
  const describe = (el) => `<${el.localName}${typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : ''}> "${(el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40)}"`;
  for (const el of document.querySelectorAll('a[href], button, input, [tabindex="0"]')) {
    if (el.closest('[hidden], [aria-hidden="true"], .visually-hidden, .skip-link')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const style = getComputedStyle(el);
    if (style.visibility !== 'visible' || Number(style.opacity) === 0 || style.pointerEvents === 'none') continue;
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (x < 1 || y < 1 || x > innerWidth - 1 || y > innerHeight - 1) continue;
    const hit = document.elementFromPoint(x, y);
    if (!hit || el.contains(hit) || hit.contains(el)) continue;
    if (floating(hit) && !floating(el)) continue;
    out.push(`${describe(el)} is covered by ${describe(hit)}`);
  }
  return out;
}
