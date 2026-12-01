// A pixel front: the new state of the page grows out of one point as a front of squares, the
// way the living field draws light. Inside the front the page is already new, at the front the
// new page comes in as squares that grow cell by cell, beyond it the old page still stands.
// Nothing passes through an in-between colour. Used for the theme, from the theme button.
//
// Works on a view transition: the old snapshot stands still (CSS in shell.css sets that for
// [data-transition]), and the new one is clipped to the front, which this module moves each
// frame through one animation on ::view-transition-new(root).

const BAND_CELLS = 5; // how many cells deep the front of growing squares is
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * The outline of the new page at a moment: whole cells inside the front, merged into one
 * rectangle per row, and a square of growing size in every cell of the front.
 */
function frontPath(ox: number, oy: number, radius: number, w: number, hgt: number, cell: number): string {
  const band = BAND_CELLS * cell;
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(hgt / cell);
  let d = '';
  for (let r = 0; r < rows; r++) {
    const y = r * cell;
    const cy = y + cell / 2;
    let runStart = -1;
    for (let c = 0; c <= cols; c++) {
      let k = 0;
      if (c < cols) {
        const cx = c * cell + cell / 2;
        k = (radius - Math.hypot(cx - ox, cy - oy)) / band + BAYER4[(r & 3) * 4 + (c & 3)] * 0.5;
      }
      if (k >= 1) {
        if (runStart < 0) runStart = c;
        continue;
      }
      if (runStart >= 0) {
        d += `M${runStart * cell} ${y}H${c * cell}V${y + cell}H${runStart * cell}Z`;
        runStart = -1;
      }
      if (k > 0.08) {
        const side = Math.max(2, Math.round(cell * k));
        const x0 = c * cell + Math.round((cell - side) / 2);
        const y0 = y + Math.round((cell - side) / 2);
        d += `M${x0} ${y0}h${side}v${side}h${-side}z`;
      }
    }
  }
  // An empty path would show the whole snapshot; a zero square shows nothing.
  return d || 'M0 0h0v0z';
}

export interface FrontOptions {
  /** Where the front starts, in window coordinates. */
  x: number;
  y: number;
  /** Time for the front to cover the farthest corner of a large window. */
  duration: number;
}

// The change running now, if any. Only one runs at a time: a view transition started over an
// unfinished one can take the whole tab down in Chromium, so a new change while one runs is
// drawn at once instead (see theme.ts).
let active: { transition: ViewTransition; cancel(): void } | null = null;

/** True while a change is on screen, from its start until its transition has finished. */
export function frontRunning(): boolean {
  return active !== null;
}

/** Ends the running change at once, if there is one. */
export function cancelFront(): void {
  active?.cancel();
}

/**
 * Starts a view transition for `update` and grows the new page over the old one from a point.
 * `kind` goes on <html> as data-transition while it runs. Call only when frontRunning() is
 * false.
 */
export function startFront(kind: string, update: () => void, options: FrontOptions): ViewTransition {
  const root = document.documentElement;
  const w = window.innerWidth;
  const hgt = window.innerHeight;
  const ox = Math.min(w, Math.max(0, options.x));
  const oy = Math.min(hgt, Math.max(0, options.y));
  // The same cells as the living field: 12 px, 10 on a phone.
  const cell = w < 640 ? 10 : 12;
  const far = Math.max(Math.hypot(ox, oy), Math.hypot(w - ox, oy), Math.hypot(ox, hgt - oy), Math.hypot(w - ox, hgt - oy));
  const band = BAND_CELLS * cell;
  // Less ground to cover takes a little less time; the front keeps about the same pace.
  const duration = Math.round(options.duration * Math.min(1, Math.max(0.75, far / 1400)));

  root.dataset.transition = kind;
  const transition = document.startViewTransition(update);
  let frame = 0;
  let cancelled = false;
  // The clip animation lives on <html> and would outlast its transition (fill: both), so the
  // next change would start with this one's clip on its snapshot. It ends with its change.
  let animation: Animation | null = null;
  const self = {
    transition,
    cancel() {
      cancelled = true;
      cancelAnimationFrame(frame);
      transition.skipTransition();
    },
  };
  active = self;
  transition.finished
    .catch(() => {})
    .finally(() => {
      cancelled = true;
      cancelAnimationFrame(frame);
      animation?.cancel();
      animation = null;
      if (active !== self) return;
      active = null;
      delete root.dataset.transition;
    });
  // While the page is still loading the browser can hold the capture back; the change must
  // not wait for it.
  const guard = window.setTimeout(() => transition.skipTransition(), 600);
  transition.updateCallbackDone.finally(() => clearTimeout(guard)).catch(() => {});

  transition.ready
    .then(() => {
      if (cancelled) return;
      // One animation on the new snapshot carries the clip, so each frame touches only that
      // pseudo-element's style, not the page's.
      const clip = (path: string) => [{ clipPath: `path('${path}')` }, { clipPath: `path('${path}')` }];
      const clipping = root.animate(clip('M0 0h0v0z'), {
        pseudoElement: '::view-transition-new(root)',
        duration: duration + 400,
        fill: 'both',
      });
      animation = clipping;
      const start = performance.now();
      const step = (now: number) => {
        if (cancelled) return;
        const t = Math.min(1, (now - start) / duration);
        const radius = -band + easeInOut(t) * (far + 2 * band);
        if (t < 1) {
          (clipping.effect as KeyframeEffect).setKeyframes(clip(frontPath(ox, oy, radius, w, hgt, cell)));
          frame = requestAnimationFrame(step);
        } else {
          transition.skipTransition(); // the new page covers everything: drop the snapshots now
        }
      };
      frame = requestAnimationFrame(step);
    })
    .catch(() => {
      // Skipped (the guard fired, or the change was ended): the update has run anyway.
    });

  return transition;
}
