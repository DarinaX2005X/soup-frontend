// The company's name made of pixels. Thousands of small squares stand where the letters are;
// the pointer pushes them aside and they flow back like water, wobbling a little before they
// settle. Two looks from one mechanism:
// - "hero" (the first screen's h1): an even mosaic of ink squares with a few accent ones in
//   it, so the name reads as print at once. A slow band of light passes over it from the upper left;
//   squares the pointer moves light up in the accent until they are home again.
// - "footer" (a decorative wordmark in the footer scene): a sparse glowing halftone in the
//   accent, squares larger near the ground and smaller up high, as if lit by the dawn under it.
//
// The real text stays in the element and is laid out by the browser, in any script and any
// direction; the pixels are drawn over its own letters (sampled from the laid-out text), and
// only then the text itself turns transparent. If anything fails, or the letters are too small
// to hold pixels, the element stays ordinary text. The canvas is aria-hidden and takes no
// pointer events. Under prefers-reduced-motion the pixels stand still.

export interface FitOptions {
  /** Largest font size in px. */
  max: number;
  /** Smallest font size in px. */
  min: number;
  /** Most lines the name may take. */
  maxLines: number;
  /** Tallest the whole name may be, in px. */
  maxHeight?: number;
  /** Keep the name on one line when it can be at least this large there. */
  oneLineFrom?: number;
}

export interface PixelNameOptions {
  variant?: 'hero' | 'footer';
  /** Size the text to its box first (short names larger, long ones on a few lines). A
   *  function is asked again on every resize, e.g. heroFit. */
  fit?: FitOptions | (() => FitOptions);
  /** Below this font size the name stays plain text. Default 56 (hero), 40 (footer). */
  minPixelSize?: number;
  /** Size and draw it only when it comes near the screen (a name far down the page). */
  lazy?: boolean;
}

export interface PixelName {
  /** Removes the pixels and gives the text its colour back. */
  stop(): void;
}

// Scripts whose letters join or combine: drawn word by word so their shapes stay right.
const COMPLEX = /[֐-ࣿיִ-﷿ﹰ-﻿ऀ-෿ༀ-࿿က-႟ក-᢯]/;
const FRAME_IDLE_MS = 50; // the light sweep alone needs no more than 20 frames a second

interface Look {
  /** Font size divided by this gives the cell. */
  density: number;
  minCell: number;
  maxCell: number;
  /** Spring towards home and the share of speed kept each frame (at 60 frames a second). */
  spring: number;
  keep: number;
}

const LOOKS: Record<'hero' | 'footer', Look> = {
  hero: { density: 34, minCell: 3, maxCell: 7, spring: 0.045, keep: 0.86 },
  footer: { density: 46, minCell: 4, maxCell: 8, spring: 0.032, keep: 0.9 },
};

type Segmenter = { segment(t: string): Iterable<{ segment: string; index: number }> };
type SegmenterClass = new (l?: string, o?: object) => Segmenter;
// Made once: building a segmenter is costly on a slow phone.
const segmenters: Partial<Record<'grapheme' | 'word', Segmenter | null>> = {};
function segmenter(granularity: 'grapheme' | 'word'): Segmenter | null {
  if (!(granularity in segmenters)) {
    const Seg = (Intl as unknown as { Segmenter?: SegmenterClass }).Segmenter;
    segmenters[granularity] = Seg ? new Seg(undefined, { granularity }) : null;
  }
  return segmenters[granularity] ?? null;
}

// Text where a letter is more than one code point, or words are not split by spaces, needs
// the segmenter; plain text does without it.
const NEEDS_GRAPHEMES = /[̀-ͯ҃-҉֑-ׇؐ-ًؚ-ٟऀ-໿က-႟ក-៿‍️\u{1f000}-\u{1faff}]/u;
const NEEDS_WORDS = /[฀-໿က-႟ក-៿　-鿿가-힯豈-﫿]/;

function graphemes(text: string): string[] {
  if (!NEEDS_GRAPHEMES.test(text)) return [...text];
  const seg = segmenter('grapheme');
  return seg ? [...seg.segment(text)].map((s) => s.segment) : [...text];
}

function words(text: string): Array<{ text: string; index: number }> {
  const seg = NEEDS_WORDS.test(text) ? segmenter('word') : null;
  if (seg) return [...seg.segment(text)].map((s) => ({ text: s.segment, index: s.index }));
  const out: Array<{ text: string; index: number }> = [];
  const re = /\S+|\s+/g;
  for (let m = re.exec(text); m; m = re.exec(text)) out.push({ text: m[0], index: m.index });
  return out;
}

/** A pseudo-random number in 0..1 from an integer, so every particle keeps its own look. */
function rand(i: number): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Sets the element's font size so its text fills its box: as large as `max`, never more than
 * `maxLines` lines or `maxHeight` tall, never a word wider than the box. Returns the size.
 */
export function fitName(el: HTMLElement, fit: FitOptions): number {
  // Every size tried is measured on a hidden copy of the element laid out on its own (absolute,
  // with layout containment), so trying a size relays out that copy, not the whole page under
  // the name. The element itself gets the size once, at the end.
  const box = el.clientWidth;
  const probe = el.cloneNode(true) as HTMLElement;
  probe.querySelector(':scope > .pixel-name__canvas')?.remove();
  probe.removeAttribute('id');
  probe.setAttribute('aria-hidden', 'true');
  Object.assign(probe.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    width: `${box}px`,
    visibility: 'hidden',
    pointerEvents: 'none',
    contain: 'layout style',
  });
  (el.parentElement ?? document.body).append(probe);
  try {
    const best = fitProbe(probe, box, fit);
    el.style.fontSize = `${best}px`;
    return best;
  } finally {
    probe.remove();
  }
}

function fitProbe(el: HTMLElement, box: number, fit: FitOptions): number {
  if (fit.oneLineFrom && fit.maxLines > 1) {
    const one = fitProbe(el, box, { ...fit, maxLines: 1, oneLineFrom: undefined });
    if (one >= fit.oneLineFrom) return one;
    return fitProbe(el, box, { ...fit, oneLineFrom: undefined });
  }
  const cs = getComputedStyle(el);
  const ratio = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) || 1;
  el.style.overflowWrap = 'normal';
  el.style.setProperty('word-break', 'normal');
  const range = document.createRange();

  // The size is worked out from one measure at 100 px (the text in one line, and its widest
  // word), then checked once or twice in the real layout.
  const REF = 100;
  el.style.fontSize = `${REF}px`;
  el.style.whiteSpace = 'nowrap';
  range.selectNodeContents(el);
  const line = range.getBoundingClientRect().width || 1;
  let word = 0;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    for (const w of words(node.nodeValue ?? '')) {
      if (!w.text.trim()) continue;
      range.setStart(node, w.index);
      range.setEnd(node, w.index + w.text.length);
      word = Math.max(word, range.getBoundingClientRect().width);
    }
  }
  el.style.whiteSpace = '';
  word = word || line;
  let best = fit.min;
  for (let lines = 1; lines <= fit.maxLines; lines++) {
    // Balanced lines are a little wider than an exact share of the text.
    const need = Math.max(lines === 1 ? line : (line / lines) * 1.12, word);
    let size = (REF * box) / need;
    if (fit.maxHeight) size = Math.min(size, fit.maxHeight / (lines * ratio));
    best = Math.max(best, Math.min(fit.max, size));
    if (need === word) break; // more lines cannot make the widest word narrower
  }
  best = Math.floor(best);

  // The check in the real layout: smaller in small steps until it fits.
  range.selectNodeContents(el);
  const fits = (size: number) => {
    el.style.fontSize = `${size}px`;
    const height = el.scrollHeight;
    const n = Math.round(height / (size * ratio));
    return range.getBoundingClientRect().width <= box + 1 && n <= fit.maxLines && (!fit.maxHeight || height <= fit.maxHeight + 1);
  };
  for (let k = 0; k < 8 && best > fit.min && !fits(best); k++) best = Math.max(fit.min, Math.floor(best * 0.94));
  range.detach();
  return best;
}

/** Draws the element's own text into a canvas context at the positions the browser gave it. */
function drawText(el: HTMLElement, ctx: CanvasRenderingContext2D, ox: number, oy: number, scale: number): void {
  const cs = getComputedStyle(el);
  const size = parseFloat(cs.fontSize);
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${size * scale}px ${cs.fontFamily}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = '0px';
  ctx.fillStyle = '#000';
  const range = document.createRange();
  const draw = (text: string, rect: DOMRect) => {
    const m = ctx.measureText(text);
    const a = m.fontBoundingBoxAscent ?? size * scale * 0.8;
    const d = m.fontBoundingBoxDescent ?? size * scale * 0.2;
    const h = rect.height * scale;
    ctx.fillText(text, (rect.left - ox) * scale, (rect.top - oy) * scale + (h - (a + d)) / 2 + a);
  };
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const value = node.nodeValue ?? '';
    for (const w of words(value)) {
      if (!w.text.trim()) continue;
      range.setStart(node, w.index);
      range.setEnd(node, w.index + w.text.length);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);
      if (COMPLEX.test(w.text) && rects.length === 1) {
        draw(w.text, rects[0]);
        continue;
      }
      // Letter by letter: exact positions, letter spacing included.
      let offset = w.index;
      for (const g of graphemes(w.text)) {
        range.setStart(node, offset);
        range.setEnd(node, offset + g.length);
        offset += g.length;
        const r = range.getClientRects()[0];
        if (r && r.width > 0 && g.trim()) draw(g, r);
      }
    }
  }
  range.detach();
}

/** Sizes for the first screen's name at the current window size. */
export function heroFit(): FitOptions {
  const h = window.innerHeight || 800;
  return { max: 360, min: 40, maxLines: 3, maxHeight: Math.max(170, Math.min(400, h * 0.38)) };
}

export function attachPixelName(el: HTMLElement, options: PixelNameOptions = {}): PixelName {
  const variant = options.variant ?? 'hero';
  const look = LOOKS[variant];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const darkQuery = matchMedia('(prefers-color-scheme: dark)');
  el.classList.add('pixel-name', `pixel-name--${variant}`);
  // The field behind keeps only its small dim squares under the name, so the name reads.
  const ownField = !el.dataset.field;
  if (ownField) el.dataset.field = 'soft';

  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let stopped = false;
  let count = 0;
  let hx = new Float32Array(0);
  let hy = new Float32Array(0);
  let px = new Float32Array(0);
  let py = new Float32Array(0);
  let vx = new Float32Array(0);
  let vy = new Float32Array(0);
  let size = new Float32Array(0);
  let tone = new Uint8Array(0);
  let luck = new Float32Array(0);
  let freq = new Float32Array(0);
  let cell = 4;
  let pad = 0;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let radius = 60;
  let palette: string[] = [];
  let raf = 0;
  let timer = 0;
  let running = false;
  let visible = false;
  let awake = false;
  let lastFrame = 0;
  let lastWidth = -1;
  const started = performance.now();
  const pointer = { x: 0, y: 0, vx: 0, vy: 0, on: false, at: 0 };

  function readPalette(): void {
    const cs = getComputedStyle(el);
    palette = [1, 2, 3, 4, 5].map((i) => cs.getPropertyValue(`--name-${i}`).trim() || cs.color);
  }

  function build(): boolean {
    const cs = getComputedStyle(el);
    const fontSize = parseFloat(cs.fontSize);
    const min = options.minPixelSize ?? (variant === 'hero' ? 56 : 40);
    if (!(fontSize >= min) || !(el.textContent ?? '').trim()) return false;
    cell = Math.round(Math.min(look.maxCell, Math.max(look.minCell, fontSize / look.density)));
    // The canvas covers exactly the element's own box (its padding leaves the letters room),
    // so nothing of it lies over the words or buttons around the name.
    pad = 0;
    radius = Math.min(96, Math.max(40, fontSize * 0.24));
    const box = el.getBoundingClientRect();
    width = Math.ceil(box.width + 2 * pad);
    height = Math.ceil(box.height + 2 * pad);
    if (width < 4 || height < 4) return false;

    // The text, drawn small enough to be cheap to read back: one sample per cell is plenty.
    // Three samples across a cell are enough; large glyphs are slow to draw on a phone.
    const scale = Math.min(1, 3 / cell);
    const sw = Math.ceil(width * scale);
    const sh = Math.ceil(height * scale);
    const scratch = document.createElement('canvas');
    scratch.width = sw;
    scratch.height = sh;
    const sctx = scratch.getContext('2d', { willReadFrequently: true });
    if (!sctx) return false;
    drawText(el, sctx, box.left - pad, box.top - pad, scale);
    const alpha = sctx.getImageData(0, 0, sw, sh).data;
    const at = (x: number, y: number) => {
      const ix = Math.min(sw - 1, Math.max(0, Math.round(x * scale)));
      const iy = Math.min(sh - 1, Math.max(0, Math.round(y * scale)));
      return alpha[(iy * sw + ix) * 4 + 3] / 255;
    };

    const cols = Math.floor(width / cell);
    const rows = Math.floor(height / cell);
    const list: number[] = [];
    let top = Infinity;
    let bottom = -Infinity;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c + 0.5) * cell;
        const y = (r + 0.5) * cell;
        const q = cell * 0.3;
        const cover = (at(x, y) * 2 + at(x - q, y - q) + at(x + q, y - q) + at(x - q, y + q) + at(x + q, y + q)) / 6;
        if (cover < 0.2) continue;
        list.push(x, y, cover);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    count = list.length / 3;
    if (count === 0) return false;
    hx = new Float32Array(count);
    hy = new Float32Array(count);
    px = new Float32Array(count);
    py = new Float32Array(count);
    vx = new Float32Array(count);
    vy = new Float32Array(count);
    size = new Float32Array(count);
    tone = new Uint8Array(count);
    luck = new Float32Array(count);
    freq = new Float32Array(count);
    const span = Math.max(1, bottom - top);
    for (let i = 0; i < count; i++) {
      const x = list[i * 3];
      const y = list[i * 3 + 1];
      const cover = list[i * 3 + 2];
      hx[i] = px[i] = x;
      hy[i] = py[i] = y;
      const r1 = rand(i * 2 + 1);
      const r2 = rand(i * 2 + 7);
      luck[i] = rand(i + 101);
      freq[i] = 0.6 + rand(i + 3) * 0.9;
      if (variant === 'hero') {
        // Print: an even mosaic of whole squares one pixel apart, a step smaller at the edges
        // of the letters; a few in the quieter ink and a few in the accent.
        const gap = cell >= 6 ? 2 : 1;
        size[i] = cover > 0.72 ? cell - gap : cover > 0.45 ? cell - gap - 1 : Math.max(2, cell - gap - 2);
        tone[i] = r2 < 0.045 ? 2 : 0;
        void r1;
      } else {
        // Dawn: lit from below, so squares grow towards the ground; scattered brightness.
        const low = (y - top) / span;
        size[i] = cell * (0.58 + 0.32 * low * low + 0.12 * r1) * Math.sqrt(cover);
        tone[i] = r2 < 0.1 ? 3 : r2 < 0.45 ? 2 : r2 < 0.8 ? 1 : 0;
      }
    }

    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'pixel-name__canvas';
      canvas.setAttribute('aria-hidden', 'true');
      el.append(canvas);
    }
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.style.left = `${-pad + (box.left - el.getBoundingClientRect().left)}px`;
    canvas.style.top = `${-pad}px`;
    ctx = canvas.getContext('2d');
    readPalette();
    return Boolean(ctx);
  }

  // Five batches: three tones, the accent sweep and the squares the pointer moved.
  function draw(now: number): void {
    if (!ctx || !canvas) return;
    const t = reduce.matches ? 0 : (now - started) / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // The hero's band of light: it crosses the name from the upper left every 7 seconds.
    const period = 7;
    const phase = (t % period) / period;
    const diag = width + height;
    const sweep = variant === 'hero' && !reduce.matches ? -0.2 * diag + phase * 1.6 * diag : -1e9;
    const band = Math.max(80, height * 0.5);
    // One pass sorts every square into its batch; then five fills.
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const near = cell * cell * 0.5;
    const hero = variant === 'hero';
    const still = reduce.matches;
    for (let i = 0; i < count; i++) {
      const dx = px[i] - hx[i];
      const dy = py[i] - hy[i];
      let s = size[i];
      let k = tone[i];
      if (dx * dx + dy * dy > near) k = 4;
      else if (hero) {
        // The band of light only recolours squares, so the mosaic itself never shimmers.
        const d = (hx[i] + hy[i] * 0.6 - sweep) / band;
        if (d > -1 && d < 1 && luck[i] < (1 - d * d) * 0.55) k = 3;
      } else if (!still && Math.sin(t * freq[i] + luck[i] * 6.283) > 0.93) {
        // A slow twinkle: a few squares brighten and grow for a moment.
        k = 3;
        s *= 1.25;
      }
      // Whole device pixels: every square of one size is exactly that size.
      const side = Math.max(1, Math.round(s * dpr));
      paths[k].rect(Math.round(px[i] * dpr) - (side >> 1), Math.round(py[i] * dpr) - (side >> 1), side, side);
    }
    for (let b = 0; b < 5; b++) {
      ctx.fillStyle = palette[b] ?? palette[0];
      ctx.fill(paths[b]);
    }
  }

  // One step of the water: springs home, the pointer pushes and drags along its way.
  function step(dt: number): void {
    const k = look.spring * dt;
    const keep = Math.pow(look.keep, dt);
    const r2 = radius * radius;
    const on = pointer.on && performance.now() - pointer.at < 1200;
    let moving = false;
    for (let i = 0; i < count; i++) {
      let ax = (hx[i] - px[i]) * k;
      let ay = (hy[i] - py[i]) * k;
      if (on) {
        const ex = px[i] - pointer.x;
        const ey = py[i] - pointer.y;
        const d2 = ex * ex + ey * ey;
        if (d2 < r2) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / radius) ** 2 * cell * 0.55 * dt;
          ax += (ex / d) * f + pointer.vx * f * 0.04;
          ay += (ey / d) * f + pointer.vy * f * 0.04;
        }
      }
      vx[i] = (vx[i] + ax) * keep;
      vy[i] = (vy[i] + ay) * keep;
      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      if (!moving && (Math.abs(vx[i]) > 0.02 || Math.abs(vy[i]) > 0.02 || Math.abs(px[i] - hx[i]) > 0.3 || Math.abs(py[i] - hy[i]) > 0.3)) moving = true;
    }
    pointer.vx *= 0.6;
    pointer.vy *= 0.6;
    awake = moving || on;
  }

  function loop(now: number): void {
    raf = 0;
    if (!running || gone()) return;
    const dt = Math.min(3, Math.max(0.25, (now - (lastFrame || now - 16.7)) / 16.7));
    lastFrame = now;
    // While the page changes its theme the pixels hold still (redrawn in the new colours at
    // the start of it); the change gets the whole frame.
    const busy = Boolean(document.documentElement.dataset.transition);
    if (!busy && (awake || pointer.on)) step(dt);
    if (!busy) draw(now);
    // At rest only the light moves: fewer frames.
    if (awake || pointer.on) raf = requestAnimationFrame(loop);
    else
      timer = window.setTimeout(
        () => {
          lastFrame = 0;
          raf = requestAnimationFrame(loop);
        },
        // Phones: the light moves at half the rate, the battery and the page come first.
        window.innerWidth < 640 ? FRAME_IDLE_MS * 2 : FRAME_IDLE_MS,
      );
  }

  function play(): void {
    if (gone()) return;
    if (stopped || !ctx) return;
    const should = visible && !document.hidden && !reduce.matches;
    if (should && !running) {
      running = true;
      lastFrame = 0;
      raf = requestAnimationFrame(loop);
    } else if (!should && running) {
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    }
    if (!should) draw(performance.now());
  }

  function local(e: PointerEvent): { x: number; y: number } | null {
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    return x < -radius || y < -radius || x > r.width + radius || y > r.height + radius ? null : { x, y };
  }

  const onMove = (e: PointerEvent) => {
    if (gone() || !visible || reduce.matches) return;
    const p = local(e);
    if (!p) {
      pointer.on = false;
      return;
    }
    if (pointer.on) {
      pointer.vx = p.x - pointer.x;
      pointer.vy = p.y - pointer.y;
    }
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.on = true;
    pointer.at = performance.now();
    if (running && !awake) {
      awake = true;
      clearTimeout(timer);
      if (!raf) raf = requestAnimationFrame(loop);
    }
  };
  // A touch, or a click: a splash. Squares around the point jump away and flow back.
  const onDown = (e: PointerEvent) => {
    if (gone() || !visible || reduce.matches) return;
    const p = local(e);
    if (!p) return;
    const reach = radius * 1.7;
    for (let i = 0; i < count; i++) {
      const ex = px[i] - p.x;
      const ey = py[i] - p.y;
      const d = Math.hypot(ex, ey);
      if (d > reach || d === 0) continue;
      const f = (1 - d / reach) * cell * 1.6;
      vx[i] += (ex / d) * f;
      vy[i] += (ey / d) * f;
    }
    awake = true;
    clearTimeout(timer);
    if (running && !raf) raf = requestAnimationFrame(loop);
  };
  const onLeave = () => {
    pointer.on = false;
  };
  const onVisibility = () => play();
  // In the frame after the change, not in the one that restyles the page (see pixelField).
  let themeFrame = 0;
  const onTheme = () => {
    cancelAnimationFrame(themeFrame);
    themeFrame = requestAnimationFrame((now) => {
      if (stopped) return;
      readPalette();
      draw(now);
    });
  };
  const io = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    play();
  });
  const themeWatch = new MutationObserver(onTheme);
  let resizeTimer = 0;
  const ro = new ResizeObserver(() => {
    const w = el.parentElement?.clientWidth ?? 0;
    if (w === lastWidth) return;
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      lastWidth = el.parentElement?.clientWidth ?? 0;
      rebuild();
    }, 120);
  });

  function rebuild(): void {
    if (stopped) return;
    if (options.fit) fitName(el, typeof options.fit === 'function' ? options.fit() : options.fit);
    const ok = build();
    el.classList.toggle('is-pixel', ok);
    if (!ok) {
      canvas?.remove();
      canvas = null;
      ctx = null;
      return;
    }
    draw(performance.now());
    play();
  }

  function start(): void {
    if (stopped || !el.isConnected) return;
    began = true;
    lastWidth = el.parentElement?.clientWidth ?? 0;
    rebuild();
    io.observe(el);
    if (el.parentElement) ro.observe(el.parentElement);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVisibility);
    reduce.addEventListener('change', play);
    darkQuery.addEventListener('change', onTheme);
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  // The screen that held the name was replaced: everything stops by itself.
  let began = false;
  function gone(): boolean {
    if (began && !stopped && !el.isConnected) api.stop();
    return stopped;
  }

  // The size is set before the name is first painted (no jump later): at once when the
  // element is on the page, otherwise in the frame it arrives. The pixels come when the page
  // has loaded, the font is there and the browser has a quiet moment, so they never hold up
  // the first paint.
  const fitNow = () => {
    if (options.fit) fitName(el, typeof options.fit === 'function' ? options.fit() : options.fit);
  };
  // Waits until the element is on the page (the screen may still be being built).
  const connected = new Promise<void>((resolve) => {
    if (el.isConnected) return resolve();
    let waits = 0;
    const wait = () => {
      if (stopped) return;
      if (el.isConnected) resolve();
      else if (++waits < 240) requestAnimationFrame(wait);
    };
    requestAnimationFrame(wait);
  });
  // A lazy name (the footer's) is sized and drawn only when it comes near the screen.
  const near = options.lazy
    ? connected.then(
        () =>
          new Promise<void>((resolve) => {
            const watch = new IntersectionObserver(
              (entries) => {
                if (!entries.some((e) => e.isIntersecting)) return;
                watch.disconnect();
                resolve();
              },
              { rootMargin: '1200px 0px' },
            );
            watch.observe(el);
          }),
      )
    : connected;
  void near
    .then(() => {
      if (!stopped) fitNow();
    })
    .catch(reportError);
  const loaded = new Promise<void>((resolve) => {
    const idle = () =>
      typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(() => resolve(), { timeout: 1200 }) : setTimeout(resolve, 200);
    if (document.readyState === 'complete') idle();
    else window.addEventListener('load', idle, { once: true });
  });
  void Promise.all([loaded, near])
    .then(() => document.fonts?.ready)
    .then(() => {
      const cs = getComputedStyle(el);
      const load = document.fonts?.load?.(`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, el.textContent ?? '') ?? Promise.resolve();
      return load.catch(() => undefined);
    })
    .then(() => {
      if (!stopped && el.isConnected) start();
    })
    .catch((error: unknown) => {
      // The name stays plain text; the fault is still reported.
      api.stop();
      reportError(error);
    });

  const api: PixelName = {
    stop() {
      if (stopped) return;
      stopped = true;
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearTimeout(resizeTimer);
      io.disconnect();
      ro.disconnect();
      themeWatch.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      reduce.removeEventListener('change', play);
      darkQuery.removeEventListener('change', onTheme);
      canvas?.remove();
      el.classList.remove('is-pixel');
      if (ownField) delete el.dataset.field;
    },
  };
  return api;
}

/**
 * A decorative wordmark for the footer scene: the name, very large, in glowing pixels.
 * Hidden from screen readers (the footer names the company in text). Returns the element;
 * the pixels start once it is on the page.
 */
export function createPixelWordmark(name: string): HTMLElement {
  const host = document.createElement('div');
  host.className = 'pixel-wordmark';
  host.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.className = 'pixel-wordmark__text';
  text.dir = 'auto';
  text.textContent = name;
  host.append(text);
  // The name stands on the ground: a letter that goes below the line (p, g, y) gets the room
  // it needs above the ground instead of being cut by it.
  const descent = inkDescent(name);
  if (descent > 0.12) {
    text.style.paddingBottom = `${(descent - 0.1).toFixed(3)}em`;
    text.style.marginBottom = '0';
  }
  attachPixelName(text, {
    variant: 'footer',
    lazy: true,
    fit: () => ({ max: 420, min: 32, maxLines: 2, oneLineFrom: 80, maxHeight: Math.max(160, Math.min(420, window.innerHeight * 0.42)) }),
  });
  return host;
}

/** How far the letters of `text` reach below the line, as a share of the font size. */
function inkDescent(text: string): number {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return 0.25;
  ctx.font = "700 100px Geist, 'Geist Fallback', Arial, sans-serif";
  const m = ctx.measureText(text);
  return Number.isFinite(m.actualBoundingBoxDescent) ? m.actualBoundingBoxDescent / 100 : 0.25;
}
