// Project page, #/projects/<id>.
// It answers three questions first, in plain words: what this is, who it is for and whether it
// can be used today. Then the project in the company's own words (the description), what it
// can do, and beside it the numbers, links, related projects and details. Every block is
// built only when its field has a value, so a project with three fields gets a short page,
// not a page of holes.
import './project/project.css';
import { getChildren, getParent, groupLinks, type Project, type Site } from '../data';
import { dataLink, dataText, h, type View } from '../dom';
import { projectHref } from '../router';
import { createStatusChip, linkTile } from '../kit';
import { asReturnLink } from '../shell/navigation';
import { block, icon, projectRow } from './project/parts';
import { projectIcon } from './home/parts';
import { projectPicture } from './project/picture';
import { readinessPanel } from './project/readiness';

export function renderProject(site: Site, p: Project): View {
  const parent = getParent(site, p);
  const picture = projectPicture(p);

  // Desktop: the story on the left (what it is, the description, what it can do), the
  // panel and the facts on the right. On a phone the same pieces become one column in
  // reading order: intro, panel, description, numbers, features, links, related, details.
  const content = h(
    'main',
    { class: 'pp container' },
    crumbs(parent),
    h(
      'div',
      { class: 'pp-layout' },
      h('div', { class: 'pp-main' }, intro(p, picture.tile), picture.frame, about(p), features(p)),
      h(
        'div',
        { class: 'pp-side' },
        readinessPanel(p),
        numbers(p),
        links(p),
        related(site, p, parent),
        details(site, p, picture.detail),
      ),
    ),
    pageEnd(site, p),
  );

  return { title: p.name, content };
}

function crumbs(parent: Project | null): HTMLElement {
  return h(
    'nav',
    { class: 'pp-crumbs', 'aria-label': 'Breadcrumb' },
    h(
      'ol',
      { class: 'pp-crumbs__list t-label' },
      h('li', {}, asReturnLink(h('a', { class: 'pp-crumbs__home link' }, icon('back'), 'All projects'))),
      parent &&
        h(
          'li',
          {},
          h('span', { class: 'pp-crumbs__sep', 'aria-hidden': 'true' }, '/'),
          dataText('a', parent.name, { class: 'link', href: projectHref(parent.id) }),
        ),
    ),
  );
}

function intro(p: Project, tile: Element): HTMLElement {
  return h(
    'header',
    { class: 'pp-intro' },
    h('div', { class: 'pp-intro__tile mark-host' }, tile),
    h(
      'div',
      { class: 'pp-intro__names' },
      dataText('h1', p.name, { class: 'pp-intro__name t-title', tabindex: '-1' }),
      p.tagline && dataText('p', p.tagline, { class: 'pp-intro__tagline t-lead t-quiet t-reading' }),
    ),
    p.summary && dataText('p', p.summary, { class: 'pp-intro__summary t-lead t-reading' }),
    p.audience &&
      h(
        'div',
        { class: 'pp-intro__for t-reading' },
        h('p', { class: 't-label t-strong t-quiet' }, 'Who it is for'),
        dataText('p', p.audience, { class: 't-body' }),
      ),
  );
}

/** The long description, right after the summary: the project in the company's words. */
function about(p: Project): HTMLElement | false {
  return (
    p.description.length > 0 &&
    block(
      'about',
      'About',
      't-heading',
      h(
        'div',
        { class: 'pp-about t-reading' },
        p.description.map((paragraph) => dataText('p', paragraph, { class: 't-body' })),
      ),
    )
  );
}

function features(p: Project): HTMLElement | false {
  return (
    p.features.length > 0 &&
    block(
      'features',
      'What it can do',
      't-heading',
      h(
        'ul',
        { class: 'pp-features' },
        p.features.map((f) =>
          h(
            'li',
            { class: 'pp-feature' },
            f.title && dataText('h3', f.title, { class: 't-subheading' }),
            f.text && dataText('p', f.text, { class: 't-body' }),
          ),
        ),
      ),
    )
  );
}

/** Key numbers, beside the story on a desktop. */
function numbers(p: Project): HTMLElement | false {
  return (
    p.highlights.length > 0 &&
    block(
      'numbers',
      'In numbers',
      't-subheading',
      h(
        'ul',
        { class: 'facts facts--large' },
        p.highlights.map((x) =>
          h(
            'li',
            { class: 'fact' },
            x.value && dataText('span', x.value, { class: 'fact__value' }),
            x.label && dataText('span', x.label, { class: 'fact__label' }),
          ),
        ),
      ),
    )
  );
}

/**
 * Links as tiles, in the order a visitor looks for them (website, documentation, source code
 * …): each with a pixel icon for where it leads (the kit picks it from the address, then the
 * kind) and, under the label, the kind of place in words. A link the data gave without a usable
 * address stays text in the same tile.
 */
function links(p: Project): HTMLElement | false {
  const groups = groupLinks(p.links);
  if (groups.length === 0) return false;
  const tiles = groups.flatMap((group) =>
    group.links.map((link) =>
      h('li', {}, linkTile(dataLink(link), { kind: link.kind, note: group.kind === 'other' ? null : group.label })),
    ),
  );
  return block('links', 'Links', 't-subheading', h('ul', { class: 'link-tiles' }, tiles));
}

/**
 * The parent and the children, by their marks and names. A parent the data names but the
 * list does not have (or the project itself) is shown as the text the data gives.
 */
function related(site: Site, p: Project, parent: Project | null): HTMLElement | false {
  const children = getChildren(site, p);
  if (!parent && !p.parentText && children.length === 0) return false;
  const group = (caption: string, body: HTMLElement) =>
    h('div', { class: 'pp-related__group' }, h('h3', { class: 't-label t-quiet' }, caption), body);
  const rows = (projects: Project[]) => h('ul', { class: 'pp-related' }, projects.map((x) => h('li', {}, projectRow(x))));
  return block(
    'related',
    'Related projects',
    't-subheading',
    parent && group('Part of', rows([parent])),
    !parent && p.parentText ? group('Part of', dataText('p', p.parentText, { class: 't-body t-strong pp-related__text' })) : false,
    children.length > 0 && group('Includes', rows(children)),
  );
}

function details(site: Site, p: Project, picture: HTMLElement | null): HTMLElement | false {
  const rows: HTMLElement[] = [];
  const row = (term: string, value: Node) =>
    h('div', { class: 'pp-list__item' }, h('dt', { class: 't-label t-quiet' }, term), h('dd', { class: 't-body' }, value));
  if (p.category) rows.push(row('Category', dataText('span', p.category)));
  if (p.license) rows.push(row('License', dataText('span', p.license)));
  if (p.tags.length > 0) {
    rows.push(row('Tags', h('ul', { class: 'cluster' }, p.tags.map((tag) => h('li', {}, dataText('span', tag, { class: 'tag' }))))));
  }
  if (p.featured) {
    rows.push(row('Featured', h('span', {}, 'One of the main projects of ', dataText('span', site.company.name))));
  }
  let pictureRow: HTMLElement | null = null;
  if (picture) {
    pictureRow = row('Picture', picture);
    // A local file is listed only if it fails to load; until then the row waits hidden.
    pictureRow.hidden = picture.hidden;
    rows.push(pictureRow);
  }
  if (rows.length === 0) return false;
  const section = block('details', 'Details', 't-subheading', h('dl', { class: 'pp-list' }, rows));
  const visible = () => rows.some((r) => !r.hidden);
  section.hidden = !visible();
  picture?.addEventListener('picture-detail', () => {
    if (pictureRow) pictureRow.hidden = false;
    section.hidden = !visible();
  });
  return section;
}

/**
 * The way on: back to every project (a tile as tall as the card beside it, so neither column is
 * left half empty), or straight to the next one.
 */
function pageEnd(site: Site, p: Project): HTMLElement {
  const count = site.projects.length;
  const next = count > 1 ? site.projects[(site.projects.indexOf(p) + 1) % count] : null;
  const company = site.company.name;
  return h(
    'nav',
    { class: `pp-end${next ? '' : ' pp-end--single'}`, 'aria-label': 'More projects' },
    // Back on the left, where its arrow points; the next project on the right, ahead.
    h(
      'div',
      { class: 'pp-end__all' },
      h('p', { class: 't-label t-strong t-quiet' }, company ? ['More from ', dataText('span', company)] : 'More projects'),
      asReturnLink(
        h(
          'a',
          { class: 'pp-end__back px tile' },
          h('span', { class: 'link-tile__icon' }, icon('back')),
          h(
            'span',
            { class: 'pp-end__text' },
            h('span', { class: 't-subheading' }, count > 1 ? `All ${count} projects` : 'All projects'),
            h('span', { class: 't-label t-quiet' }, 'Back to the list, as you left it'),
          ),
        ),
      ),
    ),
    next &&
      h(
        'div',
        { class: 'pp-end__next' },
        h('h2', { class: 't-label t-strong t-quiet', id: 'pp-next' }, 'Next project'),
        nextCard(next),
      ),
  );
}

/** The next project as the same card the home page uses, so it reads as one of the list. */
function nextCard(p: Project): HTMLElement {
  return h(
    'article',
    { class: 'card' },
    h(
      'div',
      { class: 'card__head' },
      projectIcon(p, 'mark--m'),
      h(
        'div',
        { class: 'card__titles' },
        h('h3', { class: 'card__name' }, dataText('a', p.name, { class: 'card__link', href: projectHref(p.id) })),
        h('div', { class: 'status-line' }, createStatusChip(p.status), p.statusNote && dataText('span', p.statusNote, { class: 'status-note' })),
      ),
    ),
    p.summary && dataText('p', p.summary, { class: 'card__summary' }),
  );
}
