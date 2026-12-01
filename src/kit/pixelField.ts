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
// - the pointer: a lens where squares grow and take the accent colour, and the company sprite
//   hops when the pointer comes near it.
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
const LENS = 120; // px, radius of the pointer lens
const FRAME_MS = 50;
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
  let frame = 0;
  let timer = 0;
  let raf = 0;
  let running = false;
  let visible = true;
  let stopped = false;
  let pointer: { x: number; y: number } | null = null;
  let hopUntil = 0;
  const started = performance.now();

  function readPalette(): void {
    const cs = getComputedStyle(host);
    palette = [1, 2, 3, 4].map((i) => cs.getPropertyValue(`--field-${i}`).trim() || 'transparent');
  }

  function collect(): void {
    loud = [...document.querySelectorAll('[data-field="loud"]')];
    calm = [...document.querySelectorAll('[data-field="calm"]')];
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
      const s = Math.max(w, h) * 0.34;
      masses.push({ x: b.left + w * 0.02 + Math.cos(t * 0.11) * w * 0.05, y: b.bottom - h * 0.1 + Math.sin(t * 0.13) * h * 0.06, s });
      masses.push({ x: b.right - w * 0.02 + Math.sin(t * 0.09) * w * 0.05, y: b.top + h * 0.12 + Math.cos(t * 0.12) * h * 0.06, s: s * 0.85 });
    }

    // The company sprite, cut by the right edge of the first loud region.
    let sx0 = 0;
    let sy0 = 0;
    let sc = 0;
    let grid: boolean[][] | null = null;
    if (sprite && louds.length) {
      const b = louds[0];
      sc = Math.max(3, Math.round(Math.min(cols, (b.bottom - b.top) / cell) * 0.065));
      sx0 = Math.round(b.right / cell) - Math.round(5.2 * sc);
      sy0 = Math.round(b.bottom / cell) - Math.round(8.4 * sc);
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

    const lensOn = pointer !== null && !still && finePointer.matches;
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
          calmF = Math.min(calmF, smooth(CALM_PAD, CALM_PAD + CALM_FADE, Math.hypot(dx, dy)));
        }

        let mass = 0;
        for (const m of masses) {
          const dx = x - m.x;
          const dy = y - m.y;
          mass += Math.exp(-(dx * dx + dy * dy) / (2 * m.s * m.s));
        }
        const n = noise(c * 0.09 + n1, r * 0.09 + scroll * 0.12 - n2, 7) * 0.65 + noise(c * 0.23 - n2, r * 0.23 + n1, 13) * 0.35;
        let v = amp * (0.22 * n + Math.min(1, mass) * (0.55 + 0.6 * n));

        if (grid) {
          const gx = Math.floor((c - sx0) / sc);
          const gy = Math.floor((r - sy0) / sc);
          const sx = Math.floor((c - sx0 - Math.ceil(sc / 3)) / sc);
          const sy = Math.floor((r - sy0 - Math.ceil(sc / 3)) / sc);
          if (gx >= 0 && gx < 7 && gy >= 0 && gy < 7 && grid[gy][gx]) v = Math.max(v, 0.78 * sprLoud);
          else if (sx >= 0 && sx < 7 && sy >= 0 && sy < 7 && grid[sy][sx]) v = Math.max(v, 0.4 * sprLoud);
        }

        let h = 0;
        if (lensOn) {
          const dx = x - pointer!.x;
          const dy = y - pointer!.y;
          const lens = Math.exp(-(dx * dx + dy * dy) / (2 * LENS * LENS));
          if (lens > 0.02) {
            v += lens * 0.6 * (0.35 + 0.65 * calmF);
            h = lens > 0.3 ? 1 : 0;
          }
        }

        v *= calmF;
        const level = Math.min(4, Math.floor(v * 4 + BAYER4[(r & 3) * 4 + (c & 3)] * 0.999));
        levels[i] = level < 0 ? 0 : level;
        hot[i] = h;
      }
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // One pass sorts the cells into eight buckets (level 1..4, plain or under the lens), then
    // each bucket is drawn with one fill colour.
    const buckets: number[][] = [[], [], [], [], [], [], [], []];
    for (let i = 0; i < levels.length; i++) {
      if (levels[i]) buckets[(levels[i] - 1) * 2 + hot[i]].push(i);
    }
    const px = cell * dpr;
    buckets.forEach((cells, b) => {
      if (!cells.length) return;
      const level = (b >> 1) + 1;
      const side = Math.max(1, Math.round(px * SIZES[level]));
      const off = Math.round((px - side) / 2);
      ctx.fillStyle = b & 1 ? palette[3] : palette[level - 1];
      for (const i of cells) {
        const c = i % cols;
        const r = (i / cols) | 0;
        ctx.fillRect(Math.round(c * px) + off, Math.round(r * px) + off, side, side);
      }
    });
  }

  function loop(now: number): void {
    raf = 0;
    if (!running) return;
    render(now);
    timer = window.setTimeout(() => {
      raf = requestAnimationFrame(loop);
    }, FRAME_MS);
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
    const r = host.getBoundingClientRect();
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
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
  const onTheme = () => {
    readPalette();
    if (!running) requestAnimationFrame(render);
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
  const idle = (fn: () => void) =>
    'requestIdleCallback' in window ? window.requestIdleCallback(fn, { timeout: 1500 }) : window.setTimeout(fn, 300);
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
