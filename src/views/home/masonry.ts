// Cards of different heights stacked like bricks: from two columns on, home.css lays the list
// on rows of 4 px and each card spans as many rows as it is tall (plus the gap under it), so
// the next card takes the place right under the shortest column instead of waiting for the
// row to end. The order in the DOM, for reading and the keyboard, stays the list order.
// When a card grows ("Read all") or the width changes, its span follows; in one column
// (phones) the spans are taken off.

const watched = new Set<HTMLElement>();
// Cards that have been on the page: only these can be gone. (Lists are built before they are
// inserted, several at a time.)
const shown = new WeakSet<HTMLElement>();
let observer: ResizeObserver | null = null;

function fit(card: HTMLElement): void {
  if (card.isConnected) shown.add(card);
  const item = card.parentElement;
  const list = item?.parentElement;
  if (!item || !list) return;
  const unit = parseFloat(getComputedStyle(list).gridAutoRows);
  if (!(unit > 0) || unit > 16) {
    item.style.removeProperty('grid-row-end');
    return;
  }
  const gap = parseFloat(getComputedStyle(item).paddingBottom) || 0;
  const span = Math.ceil((card.getBoundingClientRect().height + gap) / unit);
  item.style.gridRowEnd = `span ${span}`;
}

/** Stacks the cards of a list (ul > li > .card) without holes. */
export function masonry(list: HTMLElement): void {
  if (typeof ResizeObserver !== 'function') return;
  observer ??= new ResizeObserver((entries) => {
    for (const entry of entries) fit(entry.target as HTMLElement);
  });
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
