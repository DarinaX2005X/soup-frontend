// All projects, grouped by readiness, with search and filters above them.
// Filters start empty, so nothing is hidden until the visitor asks. Their state lives in
// the address (#/?q=…&status=…), kept with replaceState so typing never loses focus and
// the back button returns to the same filtered list.
//
// Above the list: the search field and a "Filters" button beside it, then the readiness
// chips in one line (on a phone the line scrolls sideways instead of taking half the
// screen). Category and tag are chosen in a panel that the button opens, as chips like the
// readiness ones, so the controls look and work the same everywhere.
import {
  filterOptions,
  filterProjects,
  groupByStatus,
  nestChildren,
  type FilterOption,
  type Project,
  type ProjectFilter,
  type Site,
  type StatusGroup,
  type StatusKind,
} from '../../data';
import { dataText, h, nextFrame, screenSignal, whenGone } from '../../dom';
import { emptyMarkSVG, pixelIcon, statePictureSVG } from '../../kit';
import { homeHref, parseHash } from '../../router';
import { projectCard, type Tier } from './card';
import { watchClamps } from './clamps';
import { groupHead } from './groupHead';
import { kitNode, prefersLessMotion, projectCount } from './parts';

type Filter = Required<ProjectFilter>;
const NO_FILTER: Filter = { query: '', status: '', category: '', tag: '' };

const PLACEHOLDER = { long: 'Search by name, task or tag', short: 'Name, task or tag' };

// Search and filters help from a handful of projects up; for two or three they are noise.
const TOOLS_FROM = 4;

export interface ProjectList {
  section: HTMLElement;
  /** Settles when every card of the first drawing is on the page. */
  ready: Promise<void>;
}

export interface ListOptions {
  /**
   * Builds the cards a few at a time over the first frames instead of in one go. For the first
   * screen of a visit: the list is below the fold, and the name and the words of the first
   * screen get the first frame to themselves, so a slow phone never stalls on forty cards.
   */
  progressive?: boolean;
}

export function renderProjectList(site: Site, listOptions: ListOptions = {}): ProjectList {
  const { projects } = site;
  // Everything the list starts outside its own elements ends with the screen.
  const signal = screenSignal();
  const byId = new Map(projects.map((p) => [p.id, p]));
  const options = filterOptions(projects);
  const showTools = projects.length >= TOOLS_FROM;
  let filter = showTools ? filterFromAddress(options) : { ...NO_FILTER };

  const results = h('div', { class: 'home-results' });
  const showing = h('p', { class: 'home-showing t-body t-quiet', role: 'status' });
  const clearAll = h('button', { class: 'btn btn--quiet home-clear', type: 'button' }, kitNode(pixelIcon('close')), 'Clear filters');
  const showingLine = h('div', { class: 'home-showing-line' }, showing, clearAll);

  // ---------- controls ----------

  const search = h('input', {
    class: 'field__input',
    type: 'search',
    id: 'home-search',
    placeholder: PLACEHOLDER.long,
    autocomplete: 'off',
    enterkeyhint: 'search',
  });
  search.value = filter.query;
  // On a phone the field is narrow: the same hint, shorter, so it is never cut.
  const narrow = matchMedia('(max-width: 559px)');
  const fitPlaceholder = () => (search.placeholder = narrow.matches ? PLACEHOLDER.short : PLACEHOLDER.long);
  fitPlaceholder();
  narrow.addEventListener('change', fitPlaceholder, { signal });
  const clearSearch = h(
    'button',
    { class: 'btn btn--quiet btn--icon', type: 'button', 'aria-label': 'Clear search' },
    kitNode(pixelIcon('close')),
  );

  // Every choice is a chip: pressing the chosen one again lets go of it.
  const chip = (label: string, count: number, onPress: () => void, value: string) => {
    const button = h(
      'button',
      { class: 'chip', type: 'button', 'aria-pressed': 'false', 'data-value': value },
      dataText('span', label),
      h('span', { class: 'chip__count' }, String(count)),
    );
    button.addEventListener('click', onPress);
    return button;
  };
  const statusChips = [{ value: '', label: 'All', count: projects.length }, ...options.statuses].map((o) =>
    chip(o.label, o.count, () => set({ status: filter.status === o.value ? '' : o.value }), o.value),
  );
  const facets = (['category', 'tag'] as const)
    .map((name) => ({
      name,
      title: name === 'category' ? 'Category' : 'Tag',
      chips: (name === 'category' ? options.categories : options.tags).map((o) =>
        chip(o.label, o.count, () => set(name === 'category' ? { category: filter.category === o.value ? '' : o.value } : { tag: filter.tag === o.value ? '' : o.value }), o.value),
      ),
    }))
    // A choice between fewer than two values filters nothing.
    .filter((facet) => facet.chips.length > 1);

  // On a phone the panel is taller than the screen: its last line says how many projects the
  // choice shows and takes the visitor to them.
  const showResults = h('button', { class: 'btn btn--primary home-panel__show', type: 'button' });
  const panel = h(
    'div',
    { class: 'px home-panel', id: 'home-filters', hidden: true },
    facets.map((facet) =>
      h(
        'div',
        { class: 'home-panel__group', role: 'group', 'aria-labelledby': `home-facet-${facet.name}` },
        h('h3', { class: 't-label t-strong t-quiet', id: `home-facet-${facet.name}` }, facet.title),
        h('div', { class: 'cluster' }, facet.chips),
      ),
    ),
    h('div', { class: 'home-panel__end' }, showResults),
  );
  const moreCount = h('span', { class: 'chip__count' });
  const more = h(
    'button',
    { class: 'chip home-more', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'home-filters' },
    kitNode(pixelIcon('filter')),
    h('span', {}, 'Filters'),
    moreCount,
  );
  // Escape closes the panel wherever focus is: Safari does not focus a button it clicks, so
  // after pressing a chip focus is on the page, not in the panel.
  const onEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || panel.hidden) return;
    const inside = panel.contains(document.activeElement) || document.activeElement === more;
    openPanel(false);
    if (inside || document.activeElement === document.body) more.focus({ preventScroll: true });
  };
  const openPanel = (open: boolean) => {
    panel.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
    if (open) document.addEventListener('keydown', onEscape, { signal });
    else document.removeEventListener('keydown', onEscape);
  };
  more.addEventListener('click', () => openPanel(Boolean(panel.hidden)));
  showResults.addEventListener('click', () => {
    openPanel(false);
    showingLine.scrollIntoView({ behavior: prefersLessMotion() ? 'auto' : 'smooth', block: 'start' });
    more.focus({ preventScroll: true });
  });

  search.addEventListener('input', () => set({ query: search.value }));
  clearSearch.addEventListener('click', () => {
    set({ query: '' });
    search.focus();
  });
  clearAll.addEventListener('click', () => {
    set({ ...NO_FILTER });
    search.focus();
  });

  const tools = showTools
    ? h(
        'div',
        { class: 'home-tools', role: 'search', 'aria-label': 'Projects' },
        h(
          'div',
          { class: 'home-tools__fields' },
          h(
            'label',
            { class: 'field home-tools__search' },
            h('span', { class: 'field__icon' }, kitNode(pixelIcon('search'))),
            h('span', { class: 'visually-hidden' }, 'Search projects'),
            search,
            clearSearch,
          ),
          facets.length > 0 && more,
        ),
        options.statuses.length > 1 && chipLine(statusChips, signal),
        facets.length > 0 && panel,
      )
    : null;

  // ---------- results ----------

  function set(change: Partial<Filter>): void {
    filter = { ...filter, ...change };
    history.replaceState(history.state, '', homeHref(toParams(filter)));
    update();
  }

  function update(): Promise<void> {
    search.value = filter.query;
    clearSearch.hidden = filter.query === '';
    for (const button of statusChips) button.setAttribute('aria-pressed', String(button.dataset.value === filter.status));
    for (const facet of facets) {
      for (const button of facet.chips) button.setAttribute('aria-pressed', String(button.dataset.value === filter[facet.name]));
    }
    const chosen = Number(Boolean(filter.category)) + Number(Boolean(filter.tag));
    moreCount.textContent = chosen ? String(chosen) : '';
    more.classList.toggle('is-set', chosen > 0);

    const shown = filterProjects(projects, filter);
    const filtered = isFiltered(filter);
    // Each chip counts what pressing it would show with the other choices kept, so a search
    // that finds nothing shows zeros, not the totals.
    const counts = (name: 'status' | 'category' | 'tag') => filterOptions(filterProjects(projects, { ...filter, [name]: '' }));
    const byStatus = counts('status');
    const withoutStatus = byStatus.statuses.reduce((sum, o) => sum + o.count, 0);
    for (const button of statusChips) {
      const value = button.dataset.value ?? '';
      setCount(button, value ? (byStatus.statuses.find((o) => o.value === value)?.count ?? 0) : withoutStatus);
    }
    for (const facet of facets) {
      const list = counts(facet.name)[facet.name === 'category' ? 'categories' : 'tags'];
      for (const button of facet.chips) setCount(button, list.find((o) => o.value === button.dataset.value)?.count ?? 0);
    }
    showResults.textContent = shown.length === 0 ? 'No projects to show' : `Show ${projectCount(shown.length)}`;
    showResults.toggleAttribute('disabled', shown.length === 0);
    // Unfiltered, the pressed "All" chip already says that everything is shown; the line
    // speaks only when a filter hides something, and names what is chosen.
    showing.textContent = filtered ? `Showing ${shown.length} of ${projectCount(projects.length)}. ${describe(filter, options)}`.trim() : '';
    showingLine.classList.toggle('is-idle', !filtered);
    clearAll.hidden = !filtered;
    // A search or a filter is a question: the answer comes first, so the group heads step
    // back to a line each (home.css) and the found projects move up.
    results.classList.toggle('is-filtered', filtered);
    // Whatever the cards of the last drawing started (an install block watching its size)
    // ends with that drawing.
    pass.abort();
    pass = new AbortController();

    if (projects.length === 0) {
      results.replaceChildren(emptyState('No projects are listed yet', 'Projects will appear here once they are added.'));
    } else if (shown.length === 0) {
      const action = h('button', { class: 'btn btn--secondary', type: 'button' }, 'Clear filters');
      action.addEventListener('click', () => {
        set({ ...NO_FILTER });
        search.focus();
      });
      results.replaceChildren(
        emptyState(
          filter.query ? `Nothing matches “${filter.query}”` : 'No projects match these filters',
          `Try another word, or clear the filters to see all ${projectCount(projects.length)}.`,
          action,
        ),
      );
    } else if (progressive) {
      return showGroupsSlowly(groupByStatus(shown));
    } else {
      showGroups(groupByStatus(shown));
      return Promise.resolve();
    }
    building++;
    return Promise.resolve();
  }

  // The groups with their cards, all at once.
  let building = 0;
  let pass = new AbortController();
  whenGone(signal, () => pass.abort());
  function showGroups(groups: StatusGroup[]): void {
    building++;
    const parts = groups.map((group, index) => groupSection(group, index, byId, pass.signal));
    for (const part of parts) part.fill(part.items);
    results.replaceChildren(...parts.map((part) => part.section));
    for (const part of parts) bar?.watch(part.section);
  }

  // Progressively: the heads at once, the cards a few per frame, in reading order. A newer
  // update ends an older build, and so does the end of the screen.
  async function showGroupsSlowly(groups: StatusGroup[]): Promise<void> {
    const token = ++building;
    const parts = groups.map((group, index) => groupSection(group, index, byId, pass.signal));
    results.replaceChildren();
    // Each frame takes cards while it has time: a card is laid out as soon as it is added, and
    // the frame stops after FRAME_BUDGET ms (at least one card), so a card in a rare script or
    // with a huge text costs one frame, not a frame with five others.
    let start = 0;
    for (const part of parts) {
      for (let at = 0; at < part.items.length; at++) {
        if (!start || performance.now() - start > FRAME_BUDGET) {
          await nextFrame();
          if (token !== building || signal.aborted) return;
          start = performance.now();
        }
        if (at === 0) {
          results.append(part.section);
          bar?.watch(part.section);
        }
        part.fill([part.items[at]]);
        void results.offsetHeight;
      }
    }
  }

  // The strip watches every group section that showGroups() puts on the page, so it exists
  // before the first drawing: a drawing at once (any visit to home after the first screen)
  // reaches bar.watch() before update() returns.
  const bar = showTools ? listBar(tools!, search, results, signal) : null;

  // A category or tag chosen in an earlier visit shows where it was chosen.
  if (filter.category || filter.tag) openPanel(true);
  let progressive = Boolean(listOptions.progressive);
  const ready = update();
  progressive = false;

  const section = h(
    'section',
    { class: 'home-list container', id: 'projects', tabindex: '-1', 'aria-labelledby': 'projects-title' },
    h(
      'div',
      // The field clears around the heading, which stands where the first screen's light ends.
      { class: 'home-list__intro', 'data-field': 'calm' },
      // The title of the whole list stands above the titles of its groups.
      h('h2', { class: 't-title', id: 'projects-title' },projects.length === 1 ? 'The project' : 'All projects'),
      groupByStatus(projects).length > 1 && h('p', { class: 't-lead t-quiet t-reading' }, 'Grouped by how ready they are to use, the most ready first.'),
    ),
    tools,
    showTools && showingLine,
    bar?.element,
    results,
  );
  return { section, ready };
}

// Time a frame of a progressive first drawing may spend adding cards, in ms.
const FRAME_BUDGET = 10;

/**
 * A group's section with its head; its cards go in with fill(), all at once or a few at a time.
 * Each tier of card has its own list, put in the section when its first card arrives, so a
 * group never holds an empty list. `signal` ends with the drawing the cards belong to.
 */
function groupSection(group: StatusGroup, index: number, byId: Map<string, Project>, signal: AbortSignal) {
  const id = `home-group-${index}`;
  const section = h(
    'section',
    { class: `home-group home-group--${group.kind}`, 'aria-labelledby': id, 'data-key': group.key },
    groupHead(group, id),
  );
  const parentOf = (p: Project) => (p.parentId ? byId.get(p.parentId) ?? null : null);
  const lists = new Map<Tier, HTMLElement>();
  const listOf = (tier: Tier) => {
    let list = lists.get(tier);
    if (!list) {
      list = h('ul', { class: `home-cards home-cards--${tier}` });
      lists.set(tier, list);
      section.append(list);
    }
    return list;
  };
  return {
    section,
    items: cardOrder(group.projects),
    fill(projects: Project[]) {
      const cards = projects.map((p) => {
        const tier = tierOf(p, group.kind);
        const card = projectCard(p, parentOf(p), tier, signal);
        listOf(tier).append(h('li', {}, card));
        return card;
      });
      watchClamps(cards, signal);
    },
  };
}

/**
 * How much room a project gets, by how ready its group is: the company's featured projects in
 * a group that can be used or tried are showcases, the rest of what is ready to use are large
 * cards, beta and in development ordinary cards, and the archive and unknown statuses rows.
 */
function tierOf(p: Project, kind: StatusKind): Tier {
  if (kind === 'archived' || kind === 'other') return 'row';
  if (p.featured) return 'showcase';
  return kind === 'released' ? 'large' : 'card';
}

/**
 * Featured projects first, then the others with each child right after its parent. Read row by
 * row, left to right: the grid keeps this order on every width.
 */
function cardOrder(projects: Project[]): Project[] {
  return [...projects.filter((p) => p.featured), ...nestChildren(projects.filter((p) => !p.featured))];
}

/** The readiness chips in one line; on a phone it scrolls sideways and fades where more chips wait. */
function chipLine(chips: HTMLElement[], signal: AbortSignal): HTMLElement {
  const line = h('div', { class: 'home-tools__chips' }, h('div', { class: 'home-tools__row', role: 'group', 'aria-label': 'Filter by readiness' }, chips));
  const edges = () => {
    const more = line.scrollWidth - line.clientWidth;
    line.classList.toggle('has-more-end', more > 1 && line.scrollLeft < more - 1);
    line.classList.toggle('has-more-start', more > 1 && line.scrollLeft > 1);
  };
  line.addEventListener('scroll', edges, { passive: true });
  if (typeof ResizeObserver === 'function') {
    const watch = new ResizeObserver(edges);
    watch.observe(line);
    whenGone(signal, () => watch.disconnect());
  }
  return line;
}

/**
 * A slim bar that stays at the top of the window while the list scrolls by, once the search is
 * out of view: which readiness group is passing (its head has scrolled away above its cards)
 * and a button back to the search.
 */
function listBar(tools: HTMLElement, search: HTMLInputElement, results: HTMLElement, signal: AbortSignal) {
  const pic = h('span', { class: 'home-bar__pic' });
  const name = h('span', { class: 'home-bar__name' });
  const count = h('span', { class: 'home-bar__count' });
  const toSearch = h('button', { class: 'btn btn--secondary home-bar__search', type: 'button' }, kitNode(pixelIcon('search')), 'Search');
  toSearch.addEventListener('click', () => {
    tools.scrollIntoView({ behavior: prefersLessMotion() ? 'auto' : 'smooth', block: 'start' });
    search.focus({ preventScroll: true });
  });
  // The group part repeats the heading of the group in view, so screen readers skip it.
  const group = h('div', { class: 'home-bar__group', 'aria-hidden': 'true' }, pic, name, count);
  const element = h('div', { class: 'home-bar' }, h('div', { class: 'px home-bar__inner' }, group, toSearch));

  const passing = new Set<Element>();
  const observed = new Set<Element>();
  const show = () => {
    const current = [...results.querySelectorAll<HTMLElement>(':scope > .home-group')].find((g) => passing.has(g));
    group.hidden = !current;
    if (!current) return;
    const head = current.querySelector('.home-group__head');
    pic.replaceChildren(...[...(head?.querySelectorAll('.home-group__pic') ?? [])].map((svg) => svg.cloneNode(true)));
    name.textContent = head?.querySelector('.home-group__title')?.textContent ?? '';
    count.textContent = head?.querySelector('.home-group__count')?.textContent ?? '';
  };
  // A group is "passing" while it crosses the band under the bar.
  const groups = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) passing.add(entry.target);
        else passing.delete(entry.target);
      }
      show();
    },
    { rootMargin: '-72px 0px -65% 0px' },
  );
  // The bar comes once the search has scrolled up out of view.
  // The root reaches far below the window, so the only edge the search can cross is the top
  // one, and a jump (End, a link) past it is noticed too.
  const away = new IntersectionObserver(
    (entries) => {
      element.classList.toggle('is-shown', !entries[entries.length - 1].isIntersecting);
    },
    { rootMargin: '0px 0px 100000px 0px' },
  );
  away.observe(tools);
  whenGone(signal, () => {
    groups.disconnect();
    away.disconnect();
  });
  return {
    element,
    away,
    watch(section: HTMLElement) {
      // A section that left the list is let go. "Left the list", not "off the page": a drawing
      // at once watches its sections before the list itself is on the page.
      for (const old of observed) {
        if (old.parentNode === results) continue;
        groups.unobserve(old);
        observed.delete(old);
        passing.delete(old);
      }
      observed.add(section);
      groups.observe(section);
    },
  };
}

/** An empty list. A search or filter that found nothing shows the lens over nothing. */
function emptyState(title: string, text: string, action?: HTMLElement): HTMLElement {
  return h(
    'div',
    { class: 'empty home-empty' },
    kitNode(action ? statePictureSVG('no-results', { className: 'pic--l' }) : emptyMarkSVG({ className: 'mark--m home-empty__mark' })),
    dataText('h2', title, { class: 'empty__title' }),
    h('p', { class: 'empty__text' }, text),
    action,
  );
}

/** Reads the filters from the address, dropping values that no project has. */
function filterFromAddress(options: ReturnType<typeof filterOptions>): Filter {
  const route = parseHash(location.hash);
  const params = route?.name === 'home' ? route.params : new URLSearchParams();
  const known = (value: string | null, list: FilterOption[]) => (value && list.some((o) => o.value === value) ? value : '');
  return {
    query: params.get('q') ?? '',
    status: known(params.get('status'), options.statuses),
    category: known(params.get('category'), options.categories),
    tag: known(params.get('tag'), options.tags),
  };
}

/** The number on a chip; a chip that would show nothing is quieter but stays pressable. */
function setCount(button: HTMLElement, count: number): void {
  const label = button.querySelector('.chip__count');
  if (label) label.textContent = String(count);
  button.classList.toggle('is-empty', count === 0);
}

function toParams(filter: Filter): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.query) params.set('q', filter.query);
  if (filter.status) params.set('status', filter.status);
  if (filter.category) params.set('category', filter.category);
  if (filter.tag) params.set('tag', filter.tag);
  return params;
}

function isFiltered(filter: Filter): boolean {
  return Boolean(filter.query.trim() || filter.status || filter.category || filter.tag);
}

/** "In beta, Robotics, tag Maps." for the line above the list, so the visitor sees why. */
function describe(filter: Filter, options: ReturnType<typeof filterOptions>): string {
  const label = (list: FilterOption[], value: string) => list.find((o) => o.value === value)?.label ?? value;
  const parts = [
    filter.status && label(options.statuses, filter.status),
    filter.category && label(options.categories, filter.category),
    filter.tag && `tag ${filter.tag}`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(', ')}.` : '';
}
