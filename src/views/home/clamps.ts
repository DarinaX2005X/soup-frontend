// Where a card's long text needs its "Read all". The cards stand on a plain grid (rows read
// left to right, then down), so nothing here moves them; it only watches their size, because a
// text fits its lines or not depending on the width and on the font having arrived.
//
// The ResizeObserver callback measures every card right after the browser's own layout, and
// every change is written together in the next frame, so the page is laid out once per frame
// however many cards there are.
import { applyClamps, measureClamps } from './card';

const watched = new Set<HTMLElement>();
// Cards that have been on the page: only these can be gone. (Lists are built before they are
// inserted, several at a time.)
const shown = new WeakSet<HTMLElement>();
let observer: ResizeObserver | null = null;

function onResize(entries: ResizeObserverEntry[]): void {
  const plan: Array<ReturnType<typeof measureClamps>> = [];
  // Read.
  for (const entry of entries) {
    const card = entry.target as HTMLElement;
    if (!card.isConnected) continue;
    shown.add(card);
    plan.push(measureClamps(card));
  }
  // Write, in the next frame: a change of size made inside the observer's own callback would
  // be reported in the same frame again (WebKit logs that as an error).
  if (plan.length) requestAnimationFrame(() => plan.forEach(applyClamps));
}

/**
 * Puts every "Read all" of the cards on the page in place now, in this frame, instead of in
 * the frames after the observer reports them. For a list just drawn, so the page can be
 * scrolled back to a place in it at once (going back to the list), and nothing below it moves.
 */
export function layoutCardsNow(): void {
  const cards = [...watched].filter((card) => card.isConnected);
  cards.map(measureClamps).forEach(applyClamps);
}

// Screens whose end already lets their cards go.
const tied = new WeakSet<AbortSignal>();

/** Lets go of every card that is no longer on the page. */
function releaseGone(): void {
  for (const card of watched) {
    if (card.isConnected) continue;
    observer?.unobserve(card);
    watched.delete(card);
  }
}

/**
 * Keeps the "Read all" of these cards right as their size changes. When `signal` aborts (the
 * screen of the list has been replaced), its cards are let go.
 */
export function watchClamps(cards: HTMLElement[], signal?: AbortSignal): void {
  if (typeof ResizeObserver !== 'function' || signal?.aborted) return;
  observer ??= new ResizeObserver(onResize);
  if (signal && !tied.has(signal)) {
    tied.add(signal);
    // The next screen is on the page by then: whatever is not is of this one.
    signal.addEventListener('abort', releaseGone, { once: true });
  }
  // Cards of lists that are gone (a filter rebuilt them) are let go.
  for (const card of watched) {
    if (shown.has(card) && !card.isConnected) {
      observer.unobserve(card);
      watched.delete(card);
    }
  }
  for (const card of cards) {
    if (watched.has(card)) continue;
    watched.add(card);
    observer.observe(card);
  }
}
