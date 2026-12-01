// The living pixel field behind the page: a pixel halftone. The page is divided into square
// cells; each cell holds one square whose size and colour follow a slow field of light, so
// light reads as pixels growing and shrinking rather than as a gradient. One world from top
// to bottom: light comes from the upper left, the first screen ends in a surface of slow
// waves, the list below holds large pictures of each state made of the same squares, and the
// footer stands in the dawn.
//
// What shapes the field (attributes on the page, re-read by the field itself):
// - data-field="loud" (the first screen): shafts of light falling from its upper left
//   corner, two masses of light at its corners, and along its bottom edge a surface of waves
//   across the whole width, which carries the first screen into the list below it;
// - data-field="calm" (the text of the first screen): the field fades out around it, so the
//   text always stands on a clear field;
// - data-field="picture" with data-picture="<state>" (the head of a group of projects): the
//   state picture drawn large in squares under the element, assembling pixel by pixel the
//   first time it comes into view; its moving parts move. Drawn only where the element's CSS
//   says there is room: --field-picture: below (otherwise nothing, e.g. on phones where the
//   cards cover that place);
// - data-field="horizon" (the footer scene): the dawn rising from its bottom line;
// - data-field="soft" (the footer's pixel name): inside it only the small dim squares of the
//   field remain, so pixels drawn there over the field stay readable;
// - the pointer: a small ring of lit squares breathes around it and it leaves a short trail
//   of squares; a press sends out a ring like a drop on water. Over text and controls the ring
//   and trail fade away, so they never sit under the words being read.
//
// It starts after the page is idle, draws about 20 frames a second (12 on phones), stops on a
// hidden tab and when its host is off screen, and under prefers-reduced-motion draws still
// frames only. Colours come from --field-1 … --field-4 on the host, so both themes are designed
// in CSS.

import { statePictureRows, type PictureKind } from './statePictures';

export interface PixelFieldOptions {
  /** Kept for compatibility; the field no longer draws the company into itself. */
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
const DROP_MS = 1100; // a press: how long its ring travels
const DROP_R = 260; // px, how far it goes
const ASSEMBLE_MS = 900; // a state picture assembling when it first comes into view
const FRAME_MS = 50;
// What a visitor reads or presses: the pointer ring keeps away from it.
const CONTENT = 'p, h1, h2, h3, h4, li, dt, dd, a, button, input, label, code, figure, img, svg, .card, .px, .status, .tag, .chip, .install, .field';
// How strongly each letter of a state picture lights its squares.
const PICTURE_LEVEL: Record<string, number> = { s: 0.78, k: 0.78, b: 0.78, h: 0.78, x: 0.78, d: 0.62, H: 0.62, c: 0.36, C: 0.36, w: 0.3 };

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

interface Picture {
  el: Element;
  rows: readonly string[];
  /** When it first came into view (performance.now), 0 while it has not. */
  seen: number;
  below: boolean;
}

export function startPixelField(host: HTMLElement, options: PixelFieldOptions = {}): PixelField {
  const canvas = document.createElement('canvas');
  canvas.className = 'pixel-field';
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const ctx = canvas.getContext('2d', { alpha: true })!;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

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
  let soft: Element[] = [];
  let pictures: Picture[] = [];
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
  const drops: Array<{ x: number; y: number; at: number }> = [];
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
    soft = [...scope.querySelectorAll('[data-field="soft"]')];
    const next: Picture[] = [];
    for (const el of scope.querySelectorAll<HTMLElement>('[data-field="picture"]')) {
      const known = pictures.find((p) => p.el === el);
      const below = getComputedStyle(el).getPropertyValue('--field-picture').trim() === 'below';
      next.push({ el, rows: statePictureRows((el.dataset.picture ?? 'other') as PictureKind), seen: known?.seen ?? 0, below });
    }
    pictures = next;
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

  function boxOf(el: Element, origin: DOMRect): Box | null {
    if (!el.isConnected) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null;
    return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top };
  }

  function boxesOf(list: Element[], origin: DOMRect): Box[] {
    const out: Box[] = [];
    for (const el of list) {
      const b = boxOf(el, origin);
      if (b) out.push(b);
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
    const softs = boxesOf(soft, origin);

    // Loudness of each row: 1 inside a loud region, fading out above and below it.
    const rowAmp = new Float32Array(rows);
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * cell;
      let l = 0;
      for (const b of louds) {
        const d = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
        l = Math.max(l, 1 - smooth(0, FALLOFF, d));
      }
      rowAmp[r] = QUIET + (1 - QUIET) * l;
    }

    // Masses of light: one off the lower left corner of each loud region, one off the upper
    // right, each drifting slowly on its own circle.
    const masses: Array<{ x: number; y: number; s: number }> = [];
    for (const b of louds) {
      const w = b.right - b.left;
      const h = b.bottom - b.top;
      const s = Math.max(w, h) * 0.2;
      masses.push({ x: b.left + w * 0.02 + Math.cos(t * 0.11) * w * 0.05, y: b.bottom - h * 0.22 + Math.sin(t * 0.13) * h * 0.06, s });
      masses.push({ x: b.right - w * 0.02 + Math.sin(t * 0.09) * w * 0.05, y: b.top + h * 0.3 + Math.cos(t * 0.12) * h * 0.06, s: s * 0.85 });
    }

    // The surface at the bottom of each loud region: a line of slow waves across the whole
    // width, the squares thickest right under the crest and thinning out below it.
    const surfaceDepth = Math.max(90, Math.min(160, height * 0.16));
    const surfaceAt = (b: Box, x: number) =>
      b.bottom - surfaceDepth * (0.55 + 0.22 * Math.sin(x * 0.0052 + t * 0.42) + 0.14 * Math.sin(x * 0.0131 - t * 0.71) + 0.06 * Math.sin(x * 0.031 + t * 1.3));

    // State pictures: where each one stands, at what scale, and how far it has assembled.
    const pics: Array<{ rows: readonly string[]; c0: number; r0: number; sc: number; clipR: number; progress: number }> = [];
    for (const p of pictures) {
      if (!p.below) continue;
      const b = boxOf(p.el, origin);
      const parent = p.el.parentElement ? boxOf(p.el.parentElement, origin) : null;
      if (!b || !parent) continue;
      if (parent.bottom < 0 || parent.top > height) continue;
      const sc = Math.max(1, Math.min(3, Math.floor((b.right - b.left) / (12 * cell))));
      const c0 = Math.round(b.left / cell);
      const r0 = Math.ceil(b.bottom / cell) + 2;
      const clipR = Math.floor(parent.bottom / cell);
      if (clipR - r0 < 6 * sc) continue;
      if (!p.seen && r0 * cell < height * 0.92) p.seen = now;
      const progress = still ? 1 : p.seen ? Math.min(1, (now - p.seen) / ASSEMBLE_MS) : 0;
      if (progress > 0) pics.push({ rows: p.rows, c0, r0, sc, clipR, progress });
    }

    lensLevel += ((pointer && !overContent ? 1 : 0) - lensLevel) * 0.35;
    if (lensLevel < 0.02) lensLevel = 0;
    const lensOn = pointer !== null && lensLevel > 0 && !still && finePointer.matches;
    const lensR = LENS + 4 * Math.sin(t * 4.2);
    while (trail.length && now - trail[0].at > TRAIL_MS) trail.shift();
    while (drops.length && now - drops[0].at > DROP_MS) drops.shift();
    let reach = lensR + 3 * RING;
    if (pointer) for (const p of trail) reach = Math.max(reach, Math.abs(p.x - pointer.x) + TRAIL_R, Math.abs(p.y - pointer.y) + TRAIL_R);
    const calmFade = Math.min(CALM_FADE, width * 0.12);
    const n1 = t * 0.05;
    const n2 = t * 0.035;
    // Shafts of light from the upper left, at about 35 degrees, drifting slowly sideways. The
    // stripes are sin(u) of u = x·sin − y·cos, split into a part per column and a part per row
    // (sin(a − b) = sin a cos b − cos a sin b), so a cell costs a few multiplications; the
    // surface's crest is one value per column.
    const rayCos = Math.cos(0.62);
    const raySin = Math.sin(0.62);
    const pre = louds.map((b) => {
      const crest = new Float32Array(cols);
      const sa = new Float32Array(cols);
      const ca = new Float32Array(cols);
      const sc2 = new Float32Array(cols);
      const cc2 = new Float32Array(cols);
      const sb = new Float32Array(rows);
      const cb = new Float32Array(rows);
      const sd = new Float32Array(rows);
      const cd = new Float32Array(rows);
      for (let c = 0; c < cols; c++) {
        const x = (c + 0.5) * cell;
        crest[c] = surfaceAt(b, x);
        const a = (x - b.left) * raySin * 0.016 + t * 0.12;
        const a2 = (x - b.left) * raySin * 0.0047 - t * 0.07 + 1.3;
        sa[c] = Math.sin(a);
        ca[c] = Math.cos(a);
        sc2[c] = Math.sin(a2);
        cc2[c] = Math.cos(a2);
      }
      for (let r = 0; r < rows; r++) {
        const y = (r + 0.5) * cell;
        if (y < b.top - cell || y > b.bottom + surfaceDepth) continue;
        const d = (y - b.top) * rayCos * 0.016;
        const d2 = (y - b.top) * rayCos * 0.0047;
        sb[r] = Math.sin(d);
        cb[r] = Math.cos(d);
        sd[r] = Math.sin(d2);
        cd[r] = Math.cos(d2);
      }
      return { b, crest, sa, ca, sc2, cc2, sb, cb, sd, cd, w: Math.max(1, b.right - b.left), h: Math.max(1, b.bottom - b.top) };
    });
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * cell;
      const amp = rowAmp[r];
      for (let c = 0; c < cols; c++) {
        const x = (c + 0.5) * cell;
        const i = r * cols + c;

        let calmF = 1;
        for (const b of calms) {
          const dx = x < b.left ? b.left - x : x > b.right ? x - b.right : 0;
          const dy = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
          if (dx > CALM_PAD + calmFade || dy > CALM_PAD + calmFade) continue;
          calmF = Math.min(calmF, smooth(CALM_PAD, CALM_PAD + calmFade, Math.sqrt(dx * dx + dy * dy)));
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

        for (const L of pre) {
          const b = L.b;
          if (y < b.top - cell || y > b.bottom + surfaceDepth) continue;
          // Shafts: strongest at the corner the light comes from, fading across and down.
          const fx = (x - b.left) / L.w;
          const fy = (y - b.top) / L.h;
          if (fy < 0.75 && fx < 0.85) {
            const a = Math.max(0, L.sa[c] * L.cb[r] - L.ca[c] * L.sb[r]);
            const stripes = a * a * a * (0.55 + 0.45 * (L.sc2[c] * L.cd[r] - L.cc2[c] * L.sd[r]));
            const fall = (1 - smooth(0, 0.8, fy)) * (1 - smooth(0.05, 0.9, fx + fy * 0.4));
            v = Math.max(v, stripes * fall * 1.05 * (0.9 + 0.2 * (n - 0.5)));
          }
          // The surface: a crest line of the largest squares, thinning below it.
          const below = y - L.crest[c];
          if (below > -cell * 0.5 && y < b.bottom + surfaceDepth) {
            const body = below < 0 ? 0 : Math.exp(-below / (surfaceDepth * 0.8));
            const lip = below < cell * 3 ? Math.exp(-(below * below) / (2 * cell * cell * 0.6)) : 0;
            v = Math.max(v, (0.66 * body + 0.5 * lip) * (0.88 + 0.3 * (n - 0.5)));
          }
        }

        // Large state pictures, each pixel of the drawing a block of sc × sc squares.
        for (const p of pics) {
          if (r >= p.clipR || r < p.r0 || c < p.c0) continue;
          const gx = Math.floor((c - p.c0) / p.sc);
          const gy = Math.floor((r - p.r0) / p.sc);
          if (gx > 11 || gy > 11) continue;
          let ch = p.rows[gy][gx];
          // Moving parts: bubbles rise a pixel, a cursor blinks.
          if (!still && Math.floor(t / 0.8) % 2 === 1) {
            if (gy < 11 && p.rows[gy + 1][gx] === 'b') ch = 'b';
            else if (ch === 'b') ch = '.';
          }
          if (!still && ch === 'x' && Math.floor(t / 0.55) % 2 === 1) ch = 'w';
          const lv = PICTURE_LEVEL[ch];
          if (!lv) continue;
          if (p.progress < 1 && BAYER4[((gy & 3) << 2) | (gx & 3)] > p.progress) continue;
          v = Math.max(v, lv * (0.92 + 0.16 * (n - 0.5)));
        }

        // A horizon (the footer scene): the dawn, a glow of squares rising from its bottom
        // line, highest in the middle, shimmering slowly behind the name and the walkers.
        for (const b of horizons) {
          if (y > b.bottom) continue;
          const up = b.bottom - y;
          const span = Math.max(260, (b.bottom - b.top) * 1.8);
          if (up > span) continue;
          const mid = (x - (b.left + b.right) / 2) / ((b.right - b.left) * 0.75);
          const breathe = 0.9 + 0.1 * Math.sin(t * 0.5);
          const glow = Math.exp(-up / (span * 0.55)) * Math.exp(-mid * mid) * (0.82 + 0.5 * (n - 0.5)) * breathe;
          v = Math.max(v, glow * 1.7);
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
        // A press: a ring that travels out and thins, like a drop on water.
        for (const d of drops) {
          const age = (now - d.at) / DROP_MS;
          const rad = DROP_R * (1 - (1 - age) * (1 - age));
          const e = Math.hypot(x - d.x, y - d.y) - rad;
          if (e > cell * 1.5 || e < -cell * 1.5) continue;
          const lit = (1 - age) * Math.exp(-(e * e) / (2 * cell * cell * 0.5));
          v += lit * calmF;
          if (lit > 0.45 && calmF > 0.5) h = 1;
        }

        for (const b of softs) {
          const dx = x < b.left ? b.left - x : x > b.right ? x - b.right : 0;
          const dy = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
          if (dx > 48 || dy > 48) continue;
          // Inside, only the small dim squares remain: the dawn keeps its shape behind the name.
          const f = smooth(0, 48, Math.sqrt(dx * dx + dy * dy));
          v = v * f + Math.min(v, 0.4) * (1 - f);
        }
        v *= calmF;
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
    // While the page changes its theme (a view transition on <html>), the field holds still:
    // it was redrawn in the new colours at the start, and the change gets the whole frame.
    if (!document.documentElement.dataset.transition) render(now);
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
  const onDown = (e: PointerEvent) => {
    if (reduce.matches) return;
    const r = host.getBoundingClientRect();
    drops.push({ x: e.clientX - r.left, y: e.clientY - r.top, at: performance.now() });
    if (drops.length > 4) drops.shift();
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
    window.addEventListener('pointerdown', onDown, { passive: true });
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
      window.removeEventListener('pointerdown', onDown);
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
