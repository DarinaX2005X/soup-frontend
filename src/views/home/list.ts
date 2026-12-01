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
} from '../../data';
import { dataText, h } from '../../dom';
import { emptyMarkSVG, pixelIcon, statePictureSVG } from '../../kit';
import { homeHref, parseHash } from '../../router';
import { projectCard, syncClamps } from './card';
import { groupHead } from './groupHead';
import { masonry } from './masonry';
import { kitNode, projectCount } from './parts';

type Filter = Required<ProjectFilter>;
const NO_FILTER: Filter = { query: '', status: '', category: '', tag: '' };

// Search and filters help from a handful of projects up; for two or three they are noise.
const TOOLS_FROM = 4;

export interface ProjectList {
  section: HTMLElement;
}

export function renderProjectList(site: Site): ProjectList {
  const { projects } = site;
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
    placeholder: 'Search by name, task or tag',
    autocomplete: 'off',
    enterkeyhint: 'search',
  });
  search.value = filter.query;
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
  );
  const moreCount = h('span', { class: 'chip__count' });
  const more = h(
    'button',
    { class: 'chip home-more', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'home-filters' },
    kitNode(pixelIcon('filter')),
    h('span', {}, 'Filters'),
    moreCount,
  );
  const openPanel = (open: boolean) => {
    panel.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
  };
  more.addEventListener('click', () => openPanel(Boolean(panel.hidden)));
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    openPanel(false);
    more.focus();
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
        options.statuses.length > 1 &&
          h(
            'div',
            { class: 'home-tools__chips' },
            h('div', { class: 'home-tools__row', role: 'group', 'aria-label': 'Filter by readiness' }, statusChips),
          ),
        facets.length > 0 && panel,
      )
    : null;

  // ---------- results ----------

  function set(change: Partial<Filter>): void {
    filter = { ...filter, ...change };
    history.replaceState(history.state, '', homeHref(toParams(filter)));
    update();
  }

  function update(): void {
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
    // Unfiltered, the pressed "All" chip already says that everything is shown; the line
    // speaks only when a filter hides something, and names what is chosen.
    showing.textContent = filtered ? `Showing ${shown.length} of ${projectCount(projects.length)}. ${describe(filter, options)}`.trim() : '';
    showingLine.classList.toggle('is-idle', !filtered);
    clearAll.hidden = !filtered;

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
    } else {
      results.replaceChildren(...groupByStatus(shown).map((group, index) => groupSection(group, index, byId)));
      requestAnimationFrame(() => syncClamps(results));
    }
  }

  // Text that fits its lines depends on the width and on the font being loaded.
  let resizeTimer = 0;
  const onResize = () => {
    if (!results.isConnected) return removeEventListener('resize', onResize);
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => syncClamps(results), 150);
  };
  addEventListener('resize', onResize);
  void document.fonts?.ready.then(() => syncClamps(results));

  // A category or tag chosen in an earlier visit shows where it was chosen.
  if (filter.category || filter.tag) openPanel(true);
  update();

  const section = h(
    'section',
    { class: 'home-list container', id: 'projects', tabindex: '-1', 'aria-labelledby': 'projects-title' },
    h(
      'div',
      // The field clears around the heading, which stands where the first screen's light ends.
      { class: 'home-list__intro', 'data-field': 'calm' },
      h('h2', { class: 't-heading', id: 'projects-title' }, projects.length === 1 ? 'The project' : 'All projects'),
      groupByStatus(projects).length > 1 && h('p', { class: 't-lead t-quiet t-reading' }, 'Grouped by how ready they are to use, the most ready first.'),
    ),
    tools,
    showTools && showingLine,
    results,
  );
  return { section };
}

function groupSection(group: StatusGroup, index: number, byId: Map<string, Project>): HTMLElement {
  const id = `home-group-${index}`;
  const cards = h('ul', { class: 'grid home-cards' }, cardItems(group.projects, byId));
  masonry(cards);
  return h('section', { class: 'home-group', 'aria-labelledby': id, 'data-key': group.key }, groupHead(group, id), cards);
}

/** Featured projects first, then the others with each child right after its parent. */
function cardItems(projects: Project[], byId: Map<string, Project>): HTMLElement[] {
  const featured = projects.filter((p) => p.featured);
  const rest = nestChildren(projects.filter((p) => !p.featured));
  const parentOf = (p: Project) => (p.parentId ? byId.get(p.parentId) ?? null : null);
  return [...featured, ...rest].map((p) => h('li', {}, projectCard(p, parentOf(p))));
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
