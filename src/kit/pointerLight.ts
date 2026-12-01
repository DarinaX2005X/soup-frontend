// The pointer lights what it passes over. On a card, a control or a link tile the edge
// nearest to the pointer lights up in the accent in two pixel steps, and inside a card a small
// pool of pixels follows the pointer under the text (components.css draws both from the
// --px-x / --px-y this module sets). The field behind the page has the ring and trail; this
// is the same light where the pointer meets the page's things, so it never just passes under
// them.
//
// One listener for the whole page, only for a mouse or a pen that can hover. Nothing happens
// on touch, and under prefers-reduced-motion the light still follows (it is not motion, it is
// where the pointer is) but without its fade.

// What can be lit: everything with a stepped edge that a visitor reads or presses.
const LIT = '.card, .chip, .btn, .field, .install, .link-tile:not(.link-tile--plain), .fact, .menu, .px';

export interface PointerLight {
  stop(): void;
}

export function startPointerLight(root: Document | HTMLElement = document): PointerLight {
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  let current: HTMLElement | null = null;
  let queued = false;
  let lastX = 0;
  let lastY = 0;

  function clear(): void {
    if (!current) return;
    current.style.removeProperty('--px-x');
    current.style.removeProperty('--px-y');
    current.removeAttribute('data-lit');
    current = null;
  }

  function apply(): void {
    queued = false;
    if (!current) return;
    const r = current.getBoundingClientRect();
    current.style.setProperty('--px-x', `${Math.round(lastX - r.left)}px`);
    current.style.setProperty('--px-y', `${Math.round(lastY - r.top)}px`);
  }

  const onMove = (e: Event) => {
    const ev = e as PointerEvent;
    if (!hover.matches || ev.pointerType === 'touch') return;
    // The innermost lit thing wins, except that a card stays lit while the pointer is on a
    // tag or a link inside it.
    const target = (ev.target as Element | null)?.closest?.(LIT) as HTMLElement | null;
    const el = target && target.closest('.card') && !target.matches('.btn, .link-tile, .chip') ? (target.closest('.card') as HTMLElement) : target;
    if (el !== current) {
      clear();
      current = el;
      current?.setAttribute('data-lit', '');
    }
    lastX = ev.clientX;
    lastY = ev.clientY;
    if (current && !queued) {
      queued = true;
      requestAnimationFrame(apply);
    }
  };
  const onLeave = () => clear();

  root.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  return {
    stop() {
      root.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      clear();
    },
  };
}
