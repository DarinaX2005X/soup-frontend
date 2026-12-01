// Letters assembling from pixels, the way the company's videos build every letter.
// The text is in the DOM and readable from the first paint; over it, one letter after another
// flashes as a coarse pixel mosaic of its own shape in the accent colour, refines in three
// steps and disappears, leaving the real letter. Runs once per element, after the fonts are
// ready, and does nothing under prefers-reduced-motion, for right-to-left and CJK text
// (their letters do not stand alone) and for texts longer than a heading.

const STAGGER_MS = 38;
const STEP_MS = 70;
const STEPS = [6, 12, 24]; // blocks per font size: coarse, middle, fine
const MAX_CHARS = 64;
const SKIP = /[֐-ࣿיִ-﷿ﹰ-﻿฀-໿ᄀ-ᇿ　-鿿가-힯\u{1f000}-\u{1faff}]/u;

const done = new WeakSet<Element>();

interface Glyph {
  x: number;
  y: number;
  w: number;
  h: number;
  /** For each step, the filled blocks as [x, y, size] in canvas pixels. */
  steps: Array<Array<[number, number, number]>>;
}

function graphemes(text: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: object) => { segment(t: string): Iterable<{ segment: string }> } }).Segmenter;
  return Seg ? [...new Seg(undefined, { granularity: 'grapheme' }).segment(text)].map((s) => s.segment) : [...text];
}

export interface RevealOptions {
  /** Colour of the pixels. Defaults to the --accent of the element. */
  color?: string;
  /** Milliseconds before the first letter. */
  delay?: number;
}

/** Plays the pixel assembly over the text of `element` once. Returns when it has finished. */
export async function revealText(element: HTMLElement, options: RevealOptions = {}): Promise<void> {
  if (done.has(element)) return;
  done.add(element);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const text = element.textContent ?? '';
  if (!text.trim() || text.length > MAX_CHARS || SKIP.test(text)) return;
  try {
    await document.fonts.ready;
  } catch {
    // Fonts API missing: draw with whatever is loaded.
  }
  if (!element.isConnected) return;

  const cs = getComputedStyle(element);
  const color = options.color ?? (cs.getPropertyValue('--accent').trim() || cs.color);
  const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const fontSize = parseFloat(cs.fontSize);
  const box = element.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  // Where each letter is, from the text nodes as laid out.
  const glyphs: Glyph[] = [];
  const scratch = document.createElement('canvas');
  const sctx = scratch.getContext('2d', { willReadFrequently: true })!;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    let offset = 0;
    for (const g of graphemes(node.nodeValue ?? '')) {
      const start = offset;
      offset += g.length;
      if (!g.trim()) continue;
      range.setStart(node, start);
      range.setEnd(node, offset);
      const rect = range.getClientRects()[0];
      if (!rect || rect.width < 1) continue;
      const w = Math.ceil(rect.width * dpr);
      const h = Math.ceil(rect.height * dpr);
      scratch.width = w;
      scratch.height = h;
      sctx.font = font.replace(cs.fontSize, `${fontSize * dpr}px`);
      sctx.textBaseline = 'alphabetic';
      const m = sctx.measureText(g);
      const ascent = m.fontBoundingBoxAscent ?? fontSize * dpr * 0.8;
      const descent = m.fontBoundingBoxDescent ?? fontSize * dpr * 0.2;
      sctx.clearRect(0, 0, w, h);
      sctx.fillStyle = '#000';
      sctx.fillText(g, 0, (h - (ascent + descent)) / 2 + ascent);
      const alpha = sctx.getImageData(0, 0, w, h).data;
      const steps = STEPS.map((per) => {
        const size = Math.max(2, Math.round((fontSize * dpr) / per));
        const blocks: Array<[number, number, number]> = [];
        for (let by = 0; by < h; by += size) {
          for (let bx = 0; bx < w; bx += size) {
            const cx = Math.min(w - 1, bx + (size >> 1));
            const cy = Math.min(h - 1, by + (size >> 1));
            if (alpha[(cy * w + cx) * 4 + 3] > 110) blocks.push([bx, by, size]);
          }
        }
        return blocks;
      });
      glyphs.push({ x: (rect.left - box.left) * dpr, y: (rect.top - box.top) * dpr, w, h, steps });
    }
  }
  range.detach();
  if (!glyphs.length) return;

  // The overlay sits over the element in the page, never inside it.
  const overlay = document.createElement('canvas');
  overlay.className = 'reveal-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.width = Math.ceil(box.width * dpr);
  overlay.height = Math.ceil(box.height * dpr);
  Object.assign(overlay.style, {
    position: 'absolute',
    left: `${box.left + window.scrollX}px`,
    top: `${box.top + window.scrollY}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    pointerEvents: 'none',
    zIndex: '2',
  });
  document.body.append(overlay);
  const ctx = overlay.getContext('2d')!;
  ctx.fillStyle = color;

  const delay = options.delay ?? 0;
  const total = delay + glyphs.length * STAGGER_MS + STEPS.length * STEP_MS;
  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const tick = (now: number) => {
      const t = now - t0;
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      glyphs.forEach((g, i) => {
        const local = t - delay - i * STAGGER_MS;
        if (local < 0) return;
        const step = Math.floor(local / STEP_MS);
        if (step >= STEPS.length) return;
        for (const [bx, by, size] of g.steps[step]) ctx.fillRect(Math.round(g.x + bx), Math.round(g.y + by), size, size);
      });
      if (t < total && overlay.isConnected) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
  overlay.remove();
}
