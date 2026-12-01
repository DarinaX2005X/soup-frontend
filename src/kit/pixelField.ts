// The living pixel field behind the page: a pixel halftone. The page is divided into square
// cells; each cell holds one square whose size and colour follow a slow field of light, so
// light reads as pixels growing and shrinking rather than as a gradient.
//
// What shapes the field:
// - "loud" regions (elements with data-field="loud", e.g. the first screen and the footer):
//   two masses of light anchored to their corners and a giant sprite of the company mark;
//   between them the field calms down to a faint texture;
// - "calm" regions (data-field="calm", e.g. the block with the first screen's text): the field
//   fades out around them, so text always stands on a clear field;
// - a "horizon" region (data-field="horizon", the footer scene): a glow rising from its
//   bottom line;
// - the pointer: a small ring of lit squares in the accent breathes around it, and where it
//   moves it leaves a short trail of squares that shrink back into the field; the company
//   sprite hops when the pointer comes near it. Over text and controls the ring and trail
//   fade away, so they never sit under the words being read.
//
// It starts after the page is idle, draws about 20 frames a second, stops on a hidden tab and
// when its host is off screen, and under prefers-reduced-motion draws still frames only.
// Colours come from --field-1 … --field-4 on the host, so both themes are designed in CSS.

import { markSpec } from './projectMark';

export interface PixelFieldOptions {
  /** The company name: its mark is drawn into the field as a giant sprite. */
  companyName?: string;
  /** Cell size in CSS pixels. By default 12 on wide screens, 10 on phones. */
  cell?: number;
  /** Where data-field regions are looked up (default: the whole document). */
  scope?: ParentNode;
}

export interface PixelField {
  /** Stops drawing and removes the canvas. */
  stop(): void;
  /** Draws again now, e.g. after the content under the field changed. */
  redraw(): void;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
// Square side for levels 1..4 as a share of the cell.
const SIZES = [0, 0.25, 0.42, 0.6, 0.82];
const QUIET = 0.26; // how much field remains far from the loud regions
const FALLOFF = 320; // px over which a loud region fades out above and below
const CALM_PAD = 16; // px of clear field around a calm region
const CALM_FADE = 140; // px over which the field returns after that
const LENS = 26; // px, radius of the ring around the pointer at rest
const RING = 6; // px, half width of that ring
const TRAIL_MS = 520; // how long a square lit by the passing pointer takes to fade
const TRAIL_R = 11; // px, reach of one trail point
const FRAME_MS = 50;
// What a visitor reads or presses: the pointer ring keeps away from it.
const CONTENT = 'p, h1, h2, h3, h4, li, dt, dd, a, button, input, label, code, figure, img, svg, .card, .px, .status, .tag, .chip, .install, .field';
const SPRITE_STEP_MS = 900;

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function startPixelField(host: HTMLElement, options: PixelFieldOptions = {}): PixelField {
  const canvas = document.createElement('canvas');
  canvas.className = 'pixel-field';
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const ctx = canvas.getContext('2d', { alpha: true })!;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const sprite = options.companyName ? markSpec('\u0000company', options.companyName) : null;

  let palette: string[] = [];
  let width = 0;
  let height = 0;
  let cell = 12;
  let cols = 0;
  let rows = 0;
  let dpr = 1;
  let levels = new Uint8Array(0);
  let hot = new Uint8Array(0);
  let loud: Element[] = [];
  let calm: Element[] = [];
  let horizon: Element[] = [];
  let frame = 0;
  let timer = 0;
  let raf = 0;
  let running = false;
  let visible = true;
  let stopped = false;
  let pointer: { x: number; y: number } | null = null;
  // Is the pointer over something to read or press? Then the ring fades out (0..1 below).
  let overContent = false;
  let lensLevel = 0;
  const trail: Array<{ x: number; y: number; at: number }> = [];
  let hopUntil = 0;
  const started = performance.now();

  function readPalette(): void {
    const cs = getComputedStyle(host);
    palette = [1, 2, 3, 4].map((i) => cs.getPropertyValue(`--field-${i}`).trim() || 'transparent');
  }

  function collect(): void {
    const scope = options.scope ?? document;
    loud = [...scope.querySelectorAll('[data-field="loud"]')];
    calm = [...scope.querySelectorAll('[data-field="calm"]')];
    horizon = [...scope.querySelectorAll('[data-field="horizon"]')];
  }

  function resize(): void {
    const rect = host.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    cell = options.cell ?? (width < 640 ? 10 : 12);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cols = Math.ceil(width / cell);
    rows = Math.ceil(height / cell);
    canvas.width = Math.round(cols * cell * dpr);
    canvas.height = Math.round(rows * cell * dpr);
    canvas.style.width = `${cols * cell}px`;
    canvas.style.height = `${rows * cell}px`;
    levels = new Uint8Array(cols * rows);
    hot = new Uint8Array(cols * rows);
  }

  function boxesOf(list: Element[], origin: DOMRect): Box[] {
    const out: Box[] = [];
    for (const el of list) {
      if (!el.isConnected) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      out.push({ left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top });
    }
    return out;
  }

  function render(now: number): void {
    if (frame % 40 === 0) {
      collect();
      readPalette();
    }
    frame++;
    const origin = host.getBoundingClientRect();
    if (Math.round(origin.width) !== width || Math.round(origin.height) !== height) resize();

    const still = reduce.matches;
    const t = still ? 0 : (now - started) / 1000;
    const scroll = still ? 0 : window.scrollY / cell;
    const louds = boxesOf(loud, origin);
    const calms = boxesOf(calm, origin);
    const horizons = boxesOf(horizon, origin);

    // Loudness of each row: 1 inside a loud region, fading out above and below it.
    const rowAmp = new Float32Array(rows);
    const rowLoud = new Float32Array(rows);
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * cell;
      let l = 0;
      for (const b of louds) {
        const d = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
        l = Math.max(l, 1 - smooth(0, FALLOFF, d));
      }
      rowLoud[r] = l;
      rowAmp[r] = QUIET + (1 - QUIET) * l;
    }

    // Masses of light: one off the lower left corner of each loud region, one off the upper
    // right, each drifting slowly on its own circle.
    const masses: Array<{ x: number; y: number; s: number }> = [];
    for (const b of louds) {
      const w = b.right - b.left;
      const h = b.bottom - b.top;
      const s = Math.max(w, h) * 0.22;
      masses.push({ x: b.left + w * 0.02 + Math.cos(t * 0.11) * w * 0.05, y: b.bottom - h * 0.1 + Math.sin(t * 0.13) * h * 0.06, s });
      masses.push({ x: b.right - w * 0.02 + Math.sin(t * 0.09) * w * 0.05, y: b.top + h * 0.12 + Math.cos(t * 0.12) * h * 0.06, s: s * 0.85 });
    }

    // The company sprite, cut by the right edge of the first loud region.
    let sx0 = 0;
    let sy0 = 0;
    let sc = 0;
    let grid: boolean[][] | null = null;
    const home = louds.find((b) => b.bottom > 0 && b.top < height);
    let spriteBottom = 0;
    if (sprite && home) {
      const b = home;
      const full = Math.max(3, Math.round(Math.min(cols, (b.bottom - b.top) / cell) * 0.065));
      spriteBottom = Math.floor(b.bottom / cell);
      // The sprite stands where the text leaves room: beside it at the right edge, cut by the
      // edge, or under it when the text takes the width (phones, tablets, a long name). It
      // shrinks to fit before it moves, and never stands in the clear field around the text.
      const text = calms.find((c) => c.top >= b.top && c.bottom <= b.bottom);
      const clear = (CALM_PAD + 2 * cell) / cell;
      const roomRight = text ? (b.right - text.right) / cell : cols;
      const roomBelow = text ? (b.bottom - text.bottom) / cell : 0;
      let placed = false;
      for (let s = full; s >= 2 && !placed; s--) {
        if (roomRight >= 5.2 * s + clear) {
          sc = s;
          sx0 = Math.round(b.right / cell) - Math.round(5.2 * s);
          sy0 = spriteBottom - Math.round(8.4 * s);
          placed = true;
        }
      }
      for (let s = full; s >= 2 && !placed; s--) {
        if (text && roomBelow >= 7 * s + 2) {
          sc = s;
          sx0 = cols - Math.round(5.6 * s);
          sy0 = Math.round(text.bottom / cell) + 2;
          placed = true;
        }
      }
      if (!placed) {
        sc = 2;
        sx0 = Math.round(b.right / cell) - Math.round(5.2 * sc);
        sy0 = spriteBottom - Math.round(8.4 * sc);
      }
      const hop = !still && now < hopUntil ? 1 : 0;
      sy0 -= hop * sc;
      const step = still ? 0 : Math.floor((now - started) / SPRITE_STEP_MS) % 2;
      grid = step ? sprite.frameB : sprite.frameA;
      if (pointer && !still) {
        const px = pointer.x / cell;
        const py = pointer.y / cell;
        if (px > sx0 - sc && px < sx0 + 8 * sc && py > sy0 - sc && py < sy0 + 8 * sc && now > hopUntil + 400) hopUntil = now + 320;
      }
    }

    lensLevel += ((pointer && !overContent ? 1 : 0) - lensLevel) * 0.35;
    if (lensLevel < 0.02) lensLevel = 0;
    const lensOn = pointer !== null && lensLevel > 0 && !still && finePointer.matches;
    const lensR = LENS + 4 * Math.sin(t * 4.2);
    while (trail.length && now - trail[0].at > TRAIL_MS) trail.shift();
    let reach = lensR + 3 * RING;
    if (pointer) for (const p of trail) reach = Math.max(reach, Math.abs(p.x - pointer.x) + TRAIL_R, Math.abs(p.y - pointer.y) + TRAIL_R);
    const calmFade = Math.min(CALM_FADE, width * 0.12);
    const n1 = t * 0.05;
    const n2 = t * 0.035;
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * cell;
      const amp = rowAmp[r];
      const sprLoud = rowLoud[r];
      for (let c = 0; c < cols; c++) {
        const x = (c + 0.5) * cell;
        const i = r * cols + c;

        let calmF = 1;
        for (const b of calms) {
          const dx = x < b.left ? b.left - x : x > b.right ? x - b.right : 0;
          const dy = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
          calmF = Math.min(calmF, smooth(CALM_PAD, CALM_PAD + calmFade, Math.hypot(dx, dy)));
        }
        // Under the text nothing is drawn: skip the rest of the work for this cell.
        if (calmF === 0) {
          levels[i] = 0;
          hot[i] = 0;
          continue;
        }

        let mass = 0;
        for (const m of masses) {
          const dx = x - m.x;
          const dy = y - m.y;
          const q = (dx * dx + dy * dy) / (2 * m.s * m.s);
          if (q < 9) mass += Math.exp(-q);
        }
        let n = noise(c * 0.09 + n1, r * 0.09 + scroll * 0.12 - n2, 7);
        n = mass > 0.04 ? n * 0.65 + noise(c * 0.23 - n2, r * 0.23 + n1, 13) * 0.35 : n;
        // A halftone gradient: smooth masses, the texture only roughens their edges.
        const m = Math.min(1, mass);
        let v = amp * (0.2 * n * n + m * (0.78 + 0.32 * (n - 0.5)));
        let spr = 0; // the company sprite: it keeps its full shape outside the text's own box

        if (grid) {
          // The sprite stands in a clearing of its own, so its silhouette reads.
          const gx = Math.floor((c - sx0) / sc);
          const gy = Math.floor((r - sy0) / sc);
          const sx = Math.floor((c - sx0 - Math.ceil(sc / 3)) / sc);
          const sy = Math.floor((r - sy0 - Math.ceil(sc / 3)) / sc);
          if (r >= spriteBottom) {
            // The sprite belongs to its region: nothing of it below the region's bottom.
          } else if (gx >= -1 && gx <= 7 && gy >= -1 && gy <= 7) v *= 1 - 0.85 * sprLoud;
          if (r < spriteBottom) {
            if (gx >= 0 && gx < 7 && gy >= 0 && gy < 7 && grid[gy][gx]) spr = 0.9 * sprLoud;
            else if (sx >= 0 && sx < 7 && sy >= 0 && sy < 7 && grid[sy][sx]) spr = 0.45 * sprLoud;
          }
        }

        // A horizon (the footer scene): a glow of squares rising from its bottom line, highest
        // in the middle, shimmering slowly, so the walkers stand against an evening sky.
        for (const b of horizons) {
          if (x < b.left || x > b.right || y > b.bottom) continue;
          const up = b.bottom - y;
          const span = (b.bottom - b.top) * 2.4;
          if (up > span) continue;
          const mid = (x - (b.left + b.right) / 2) / ((b.right - b.left) * 0.5);
          const breathe = 0.9 + 0.1 * Math.sin(t * 0.5);
          const glow = Math.exp(-up / (span * 0.5)) * Math.exp(-mid * mid) * (0.8 + 0.5 * (n - 0.5)) * breathe;
          v = Math.max(v, glow * 1.4);
        }

        // The pointer: a small breathing ring of lit squares right around it, and a trail of
        // squares it lit on its way that shrink back step by step.
        let h = 0;
        if (lensOn && Math.abs(y - pointer!.y) < reach && Math.abs(x - pointer!.x) < reach) {
          const d = Math.hypot(x - pointer!.x, y - pointer!.y);
          const ring = Math.exp(-((d - lensR) * (d - lensR)) / (2 * RING * RING));
          if (d < lensR * 0.6) v *= 1 - 0.7 * lensLevel;
          let lit = ring * 0.75;
          for (const p of trail) {
            const age = (now - p.at) / TRAIL_MS;
            if (age >= 1) continue;
            const e = Math.hypot(x - p.x, y - p.y);
            if (e < TRAIL_R) lit = Math.max(lit, (1 - age) * (1 - (e / TRAIL_R) * 0.5));
          }
          lit *= lensLevel;
          v += lit * calmF * calmF;
          h = lit > 0.5 && calmF > 0.5 ? 1 : 0;
        }

        v *= calmF;
        if (spr > 0 && calmF > 0) v = Math.max(v, spr);
        const level = Math.min(4, Math.floor(v * 4 + BAYER4[(r & 3) * 4 + (c & 3)] * 0.999));
        levels[i] = level < 0 ? 0 : level;
        hot[i] = h;
      }
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Eight batches (level 1..4, plain or lit by the pointer), one path and one fill each.
    const px = cell * dpr;
    for (let b = 0; b < 8; b++) {
      const level = (b >> 1) + 1;
      const lit = b & 1;
      const side = Math.max(1, Math.round(px * SIZES[level]));
      const off = Math.round((px - side) / 2);
      ctx.fillStyle = lit ? palette[3] : palette[level - 1];
      ctx.beginPath();
      let any = false;
      for (let i = 0; i < levels.length; i++) {
        if (levels[i] !== level || hot[i] !== lit) continue;
        ctx.rect(Math.round((i % cols) * px) + off, Math.round(((i / cols) | 0) * px) + off, side, side);
        any = true;
      }
      if (any) ctx.fill();
    }
  }

  function loop(now: number): void {
    raf = 0;
    if (!running) return;
    render(now);
    // Phones get fewer frames: the field moves slowly, the battery matters more.
    timer = window.setTimeout(() => {
      raf = requestAnimationFrame(loop);
    }, width < 640 ? FRAME_MS * 1.6 : FRAME_MS);
  }

  function play(): void {
    if (stopped) return;
    const should = visible && !document.hidden;
    if (reduce.matches) {
      running = false;
      if (should) requestAnimationFrame(render);
      return;
    }
    if (should && !running) {
      running = true;
      raf = requestAnimationFrame(loop);
    } else if (!should && running) {
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    }
  }

  const onVisibility = () => play();
  const onPointer = (e: PointerEvent) => {
    overContent = Boolean((e.target as Element | null)?.closest?.(CONTENT));
    const r = host.getBoundingClientRect();
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
    // Every few pixels of travel leaves a lit point behind.
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(pointer.x - last.x, pointer.y - last.y) > cell * 0.8) {
      trail.push({ x: pointer.x, y: pointer.y, at: performance.now() });
      if (trail.length > 24) trail.shift();
    }
  };
  const onLeave = () => {
    pointer = null;
  };
  // Under reduced motion the frame is still redrawn on scroll, so the field calms down as
  // the first screen leaves; nothing travels.
  let scrollQueued = false;
  const onScroll = () => {
    if (!reduce.matches || scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame((now) => {
      scrollQueued = false;
      render(now);
    });
  };
  // Redrawn at once, not on the next frame of the loop: a theme change captures the page right
  // after it, and the field must already be in the new colours then.
  const onTheme = () => {
    readPalette();
    if (width) render(performance.now());
  };
  const io = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    play();
  });
  const themeWatch = new MutationObserver(onTheme);
  const darkQuery = matchMedia('(prefers-color-scheme: dark)');

  function start(): void {
    if (stopped) return;
    resize();
    collect();
    readPalette();
    io.observe(host);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    reduce.addEventListener('change', play);
    darkQuery.addEventListener('change', onTheme);
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    canvas.classList.add('is-on');
    play();
  }

  // After the first paint and the load, when the browser has a quiet moment.
  const idle = (fn: () => void) => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 1500 });
    else setTimeout(fn, 300);
  };
  if (document.readyState === 'complete') idle(start);
  else window.addEventListener('load', () => idle(start), { once: true });

  return {
    stop() {
      stopped = true;
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      io.disconnect();
      themeWatch.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      reduce.removeEventListener('change', play);
      darkQuery.removeEventListener('change', onTheme);
      canvas.remove();
    },
    redraw() {
      collect();
      if (!running && !stopped && width) requestAnimationFrame(render);
    },
  };
}
