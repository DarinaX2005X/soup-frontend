// All projects, grouped by readiness, with search and filters above them.
// Filters start empty, so nothing is hidden until the visitor asks. Their state lives in
// the address (#/?q=…&status=…), kept with replaceState so typing never loses focus and
// the back button returns to the same filtered list.
import {
  filterOptions,
  filterProjects,
  groupByStatus,
  nestChildren,
  type FilterOption,
  type Project,
  type ProjectFilter,
  type Site,
  type StatusKind,
} from '../../data';
import { dataText, h } from '../../dom';
import { emptyMarkSVG, pixelIcon } from '../../kit';
import { homeHref, parseHash } from '../../router';
import { projectCard } from './card';
import { renderSummary } from './summary';
import { kitNode, prefersLessMotion, projectCount } from './parts';

type Filter = Required<ProjectFilter>;
const NO_FILTER: Filter = { query: '', status: '', category: '', tag: '' };

// What each readiness means for someone deciding whether to try a project.
const GROUP_NOTES: Partial<Record<StatusKind, string>> = {
  released: 'You can start using these today.',
  beta: 'These work, but are still being tested and may change.',
  in_development: 'Still being built and not ready to use yet.',
  archived: 'No longer worked on. Kept here for reference.',
};

// Search and filters help from a handful of projects up; for two or three they are noise.
const TOOLS_FROM = 4;

export interface ProjectList {
  section: HTMLElement;
  /** Scrolls to one readiness group, clearing filters first if they hide it. */
  showGroup(key: string): void;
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

  const statusChips = options.statuses.map((o) => chip(o.label, o.count, o.value));
  const allChip = chip('All', projects.length, '');
  const categorySelect = select('Category', 'Any category', options.categories);
  const tagSelect = select('Tag', 'Any tag', options.tags);

  function chip(label: string, count: number, value: string): HTMLButtonElement {
    const button = h(
      'button',
      { class: 'chip', type: 'button', 'aria-pressed': 'false', 'data-value': value },
      dataText('span', label),
      h('span', { class: 'chip__count' }, String(count)),
    );
    button.addEventListener('click', () => {
      // Pressing the chosen status again shows every status.
      set({ status: filter.status === value ? '' : value });
    });
    return button;
  }

  search.addEventListener('input', () => set({ query: search.value }));
  clearSearch.addEventListener('click', () => {
    set({ query: '' });
    search.focus();
  });
  categorySelect?.select.addEventListener('change', () => set({ category: categorySelect.select.value }));
  tagSelect?.select.addEventListener('change', () => set({ tag: tagSelect.select.value }));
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
          categorySelect?.field,
          tagSelect?.field,
        ),
        options.statuses.length > 1 &&
          h('div', { class: 'cluster home-tools__chips', role: 'group', 'aria-label': 'Filter by readiness' }, allChip, statusChips),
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
    for (const button of [allChip, ...statusChips]) {
      button.setAttribute('aria-pressed', String(button.dataset.value === filter.status));
    }
    if (categorySelect) categorySelect.select.value = filter.category;
    if (tagSelect) tagSelect.select.value = filter.tag;

    const shown = filterProjects(projects, filter);
    const filtered = isFiltered(filter);
    showing.textContent = filtered
      ? `Showing ${shown.length} of ${projectCount(projects.length)}`
      : `Showing all ${projectCount(projects.length)}`;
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
          `${describe(filter, options)}Try another word, or clear the filters to see all ${projectCount(projects.length)}.`,
          action,
        ),
      );
    } else {
      results.replaceChildren(...groupByStatus(shown).map((group, index) => groupSection(group, index, byId)));
    }
  }

  update();

  function showGroup(key: string): void {
    const find = () => [...results.querySelectorAll<HTMLElement>('.home-group')].find((g) => g.dataset.key === key);
    if (!find()) set({ ...NO_FILTER });
    const heading = find()?.querySelector<HTMLElement>('h2');
    if (!heading) return;
    heading.scrollIntoView({ behavior: prefersLessMotion() ? 'auto' : 'smooth', block: 'start' });
    heading.focus({ preventScroll: true });
  }

  const section = h(
    'section',
    { class: 'home-list container', id: 'projects', tabindex: '-1', 'aria-label': 'All projects' },
    projects.length > 0 && renderSummary(projects, showGroup),
    tools,
    showTools && h('div', { class: 'home-showing-line' }, showing, clearAll),
    results,
  );
  return { section, showGroup };
}

function groupSection(
  group: ReturnType<typeof groupByStatus>[number],
  index: number,
  byId: Map<string, Project>,
): HTMLElement {
  const id = `home-group-${index}`;
  const note = GROUP_NOTES[group.kind];
  return h(
    'section',
    { class: 'home-group', 'aria-labelledby': id, 'data-key': group.key },
    h(
      'div',
      { class: 'home-group__head' },
      h(
        'h2',
        { class: 'home-group__title t-heading', id, tabindex: '-1' },
        dataText('span', group.label),
        ' ',
        h('span', { class: 't-quiet t-num' }, String(group.projects.length)),
      ),
      note && h('p', { class: 'home-group__note t-body t-quiet' }, note),
    ),
    h(
      'ul',
      { class: 'grid home-cards' },
      cardItems(group.projects, byId),
    ),
  );
}

/**
 * Featured projects first, two to a row on large screens (an odd last one takes the whole
 * row), then the others with each child right after its parent. A project alone in its
 * group takes the whole row too, so one project never looks like a gap.
 */
function cardItems(projects: Project[], byId: Map<string, Project>): HTMLElement[] {
  const featured = projects.filter((p) => p.featured);
  const rest = nestChildren(projects.filter((p) => !p.featured));
  const parentOf = (p: Project) => (p.parentId ? byId.get(p.parentId) ?? null : null);
  return [
    ...featured.map((p, i) => {
      const wide = i === featured.length - 1 && featured.length % 2 === 1;
      return h('li', { class: wide ? 'home-cards__wide' : 'home-cards__half' }, projectCard(p, parentOf(p), wide));
    }),
    ...rest.map((p) => {
      const wide = projects.length === 1;
      return h('li', { class: wide ? 'home-cards__wide' : '' }, projectCard(p, parentOf(p), wide));
    }),
  ];
}

function emptyState(title: string, text: string, action?: HTMLElement): HTMLElement {
  return h(
    'div',
    { class: 'empty home-empty' },
    kitNode(emptyMarkSVG({ className: 'mark--m home-empty__mark' })),
    dataText('h2', title, { class: 'empty__title' }),
    h('p', { class: 'empty__text' }, text),
    action,
  );
}

/** A native select dressed as the kit's field, with a pixel arrow. Null when there is nothing to choose. */
function select(name: string, anyLabel: string, options: FilterOption[]) {
  if (options.length < 2) return null;
  const element = h(
    'select',
    { class: 'field__input', 'aria-label': name },
    h('option', { value: '' }, anyLabel),
    options.map((o) => h('option', { value: o.value, dir: 'auto' }, `${o.label} (${o.count})`)),
  );
  const field = h('label', { class: 'field home-select' }, element, kitNode(pixelIcon('back', 'icon home-select__arrow')));
  return { field, select: element };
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

/** "Filters: In beta, Robotics, tag Maps. " for the empty state, so the visitor sees why. */
function describe(filter: Filter, options: ReturnType<typeof filterOptions>): string {
  const label = (list: FilterOption[], value: string) => list.find((o) => o.value === value)?.label ?? value;
  const parts = [
    filter.status && label(options.statuses, filter.status),
    filter.category && label(options.categories, filter.category),
    filter.tag && `tag ${filter.tag}`,
  ].filter(Boolean);
  return parts.length ? `Filters: ${parts.join(', ')}. ` : '';
}
