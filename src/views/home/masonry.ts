// Cards of different heights stacked like bricks: from two columns on, home.css lays the list
// on rows of 4 px and each card spans as many rows as it is tall (plus the gap under it), so
// the next card takes the place right under the shortest column instead of waiting for the
// row to end. The order in the DOM, for reading and the keyboard, stays the list order.
// In one column (phones) the spans are taken off.
//
// The same watch decides where a long summary needs its "Read all" (card.ts): a card's size
// changes whenever its text wraps differently (a new width, the font arriving).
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
  const rows = new Map<Element, { unit: number; gap: number }>();
  const plan: Array<{ item: HTMLElement; span: number | null; clamps: ReturnType<typeof measureClamps> }> = [];
  // Read.
  for (const entry of entries) {
    const card = entry.target as HTMLElement;
    if (!card.isConnected) continue;
    shown.add(card);
    const item = card.parentElement;
    const list = item?.parentElement;
    if (!item || !list) continue;
    const grid = rows.get(list) ?? gridOf(list, item);
    rows.set(list, grid);
    const height = entry.borderBoxSize?.[0]?.blockSize ?? card.getBoundingClientRect().height;
    plan.push({ item, span: grid.unit ? Math.ceil((height + grid.gap) / grid.unit) : null, clamps: measureClamps(card) });
  }
  // Write, in the next frame: a change of size made inside the observer's own callback would
  // be reported in the same frame again (WebKit logs that as an error).
  requestAnimationFrame(() => {
    for (const { item, span, clamps } of plan) {
      setSpan(item, span);
      applyClamps(clamps);
    }
  });
}

/**
 * Lays out every card on the page now, in this frame, instead of in the frames after the
 * observer reports them: their "Read all" first (it changes a card's height), then their spans.
 * For a list just drawn, so the page can be scrolled back to a place in it at once (going back
 * to the list), and so nothing below it moves later.
 */
export function layoutCardsNow(): void {
  const cards = [...watched].filter((card) => card.isConnected);
  const clamps = cards.map(measureClamps);
  clamps.forEach(applyClamps);
  const rows = new Map<Element, { unit: number; gap: number }>();
  const plan: Array<{ item: HTMLElement; span: number | null }> = [];
  for (const card of cards) {
    const item = card.parentElement;
    const list = item?.parentElement;
    if (!item || !list) continue;
    const grid = rows.get(list) ?? gridOf(list, item);
    rows.set(list, grid);
    plan.push({ item, span: grid.unit ? Math.ceil((card.getBoundingClientRect().height + grid.gap) / grid.unit) : null });
  }
  for (const { item, span } of plan) setSpan(item, span);
}

function gridOf(list: Element, item: Element): { unit: number; gap: number } {
  const unit = parseFloat(getComputedStyle(list).gridAutoRows);
  return { unit: unit > 0 && unit <= 16 ? unit : 0, gap: parseFloat(getComputedStyle(item).paddingBottom) || 0 };
}

function setSpan(item: HTMLElement, span: number | null): void {
  if (span === null) item.style.removeProperty('grid-row-end');
  else item.style.gridRowEnd = `span ${span}`;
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
 * Stacks the cards of a list (ul > li > .card) without holes and keeps their "Read all" right.
 * When `signal` aborts (the screen of the list has been replaced), its cards are let go.
 */
export function masonry(list: HTMLElement, signal?: AbortSignal): void {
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
  for (const item of list.children) {
    const card = item.firstElementChild as HTMLElement | null;
    if (!card || watched.has(card)) continue;
    watched.add(card);
    observer.observe(card);
  }
}
