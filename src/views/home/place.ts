// Coming back from a project page with the browser's back button returns the visitor to
// the same spot in the list, with focus on the project they opened. The spot is kept in
// the home page's own history entry, so a fresh visit to the home page still starts at
// the top.

interface Place {
  y: number;
  /** href of the project link that was followed, to focus it again. */
  href: string;
}

type HomeState = { homePlace?: Place } | null;

function save(place: Place): void {
  const state = (history.state as HomeState) ?? {};
  history.replaceState({ ...state, homePlace: place }, '', location.href);
}

/** Starts keeping the place for this rendering of the home page. */
export function keepPlace(root: HTMLElement): void {
  let lastHref = (history.state as HomeState)?.homePlace?.href ?? '';
  let timer = 0;

  root.addEventListener('click', (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#/projects/"]');
    if (!link) return;
    lastHref = link.getAttribute('href')!;
    save({ y: scrollY, href: lastHref });
  });

  // Scrolling keeps the entry up to date too, for the browser's own forward and back.
  const onScroll = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (!root.isConnected) return removeEventListener('scroll', onScroll);
      save({ y: scrollY, href: lastHref });
    }, 250);
  };
  addEventListener('scroll', onScroll, { passive: true });
}

/** Puts the visitor back where they were, after the shell has placed the new page. */
export function restorePlace(root: HTMLElement): void {
  const place = (history.state as HomeState)?.homePlace;
  if (!place) return;
  requestAnimationFrame(() => {
    if (!root.isConnected) return;
    scrollTo(0, place.y);
    const link =
      root.querySelector<HTMLElement>(`.card__link[href="${CSS.escape(place.href)}"]`) ??
      root.querySelector<HTMLElement>(`a[href="${CSS.escape(place.href)}"]`);
    link?.focus({ preventScroll: true });
  });
}
