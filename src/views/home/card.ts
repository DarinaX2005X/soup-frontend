// One project in the list: what it does, who it is for, and whether it can be used today,
// readable without opening it. The whole card opens the project page.
//
// How much room a project gets follows how ready it is, so the eye lands first on what can be
// used today (list.ts picks the tier):
//   showcase  a project the company puts forward (featured) in a group that can be used or
//             tried: the whole row, its mark large and its summary in the lead role; what a
//             visitor can do now (the install command and its main link) stands under its
//             name, its category and tags at the foot of its text;
//   large     the other projects that are ready to use: the same parts, two to a row;
//   card      projects in beta and in development: mark, name, status, summary, audience, and
//             the category with the tags at the foot, three to a row;
//   row       archived projects and statuses the site has no word for: a calm line without a
//             box (mark, name, status, summary, audience) that becomes a card under the pointer.
// The name is never cut. A summary or audience far longer
// than its place stops after a few lines, and a "Read all" button under it opens the rest in
// place (clamps.ts decides where), so every word can still be read on the home page.
import type { Link, Project } from '../../data';
import { dataText, h } from '../../dom';
import { createInstallBlock, createStatusChip, linkIconName, linkIconSVG, pixelIcon } from '../../kit';
import { projectHref } from '../../router';
import { kitNode, projectIcon } from './parts';

export type Tier = 'showcase' | 'large' | 'card' | 'row';

// The mark's size class; the showcase takes the kit's default (72 px), which home.css enlarges
// on wide screens.
const MARK: Record<Tier, string> = { showcase: '', large: 'mark--m', card: 'mark--m', row: 'mark--s' };

export function projectCard(p: Project, parent: Project | null, tier: Tier, signal?: AbortSignal): HTMLElement {
  const summary = p.summary || p.tagline;
  // A note like "Part of Soup CLI, in beta" already names the parent: the name in it
  // becomes the link instead of a second line that says the same.
  const noteNamesParent = Boolean(parent && findName(p.statusNote, parent.name) >= 0);
  const titles = h(
    'div',
    { class: 'card__titles' },
    h('h4', { class: 'card__name' }, dataText('a', p.name, { class: 'card__link', href: projectHref(p.id) })),
    h('div', { class: 'status-line' }, createStatusChip(p.status), p.statusNote && statusNote(p.statusNote, noteNamesParent ? parent : null)),
    parent && !noteNamesParent && h('p', { class: 'home-card__part t-label t-quiet' }, 'Part of ', parentLink(parent)),
    p.featured && h('p', { class: 'home-card__featured t-label t-strong' }, kitNode(pixelIcon('star')), 'Featured'),
  );
  const audience = p.audience && [h('b', {}, 'For '), dataText('span', p.audience)];
  const classes = `card home-card home-card--${tier}${tier === 'showcase' ? ' card--featured' : ''}`;

  if (tier === 'row') {
    // A row says it in one paragraph: what the project does, then who it is for, so a long
    // text stops once, with one "Read all". The mark stands apart from the name, so the names
    // and the summaries of the rows each start on one line, like a table without its rules.
    const body =
      (summary || audience) &&
      h(
        'div',
        { class: 'home-card__body' },
        h(
          'p',
          { class: 'card__summary home-card__clamp' },
          summary && dataText('span', summary),
          summary && audience && ' ',
          audience && h('span', { class: 'card__audience' }, audience),
        ),
      );
    return h('article', { class: classes }, projectIcon(p, MARK[tier]), titles, body);
  }

  // The head, the text (what it does, who it is for, and the category with the tags at the
  // foot), then what can be done with it now. On a wide card (home.css) the actions stand under
  // the head and the text beside them; on a narrow one they come right after what the project
  // does, before the details. Each text has its own box, so its "Read all" stays with it.
  const foot = footOf(p);
  const text =
    (summary || audience || foot) &&
    h(
      'div',
      { class: 'home-card__text' },
      summary && h('div', { class: 'home-card__what' }, dataText('p', summary, { class: 'card__summary home-card__clamp' })),
      audience && h('div', { class: 'home-card__who' }, h('p', { class: 'card__audience home-card__clamp home-card__clamp--short' }, audience)),
      foot,
    );
  return h(
    'article',
    { class: classes },
    h('div', { class: 'card__head' }, projectIcon(p, MARK[tier]), titles),
    text,
    tier === 'showcase' || tier === 'large' ? actionsOf(p, signal) : null,
  );
}

/**
 * What a visitor can do with the project now: the command that installs it and the project's
 * main link. Null when the data has neither. The command is offered only for a project that
 * can be used or tried.
 */
function actionsOf(p: Project, signal?: AbortSignal): HTMLElement | null {
  const install = (p.status.kind === 'released' || p.status.kind === 'beta') && p.install ? p.install : '';
  const link = p.links.find((l) => l.href);
  if (!install && !link) return null;
  return h('div', { class: 'home-card__act' }, install && createInstallBlock(install, 'Install command', { signal }), link && mainLink(link));
}

// A tag that only repeats the category adds nothing next to it. A card shows a few tags; the
// others are one press away, so twelve long tags do not turn the card into a column of plates.
const TAGS_SHOWN = 4;

/** The category and the tags, at the foot of the card. Null when the project has neither. */
function footOf(p: Project): HTMLElement | null {
  const tags = p.tags.filter((tag) => tag.toLocaleLowerCase() !== p.category.toLocaleLowerCase());
  if (!p.category && tags.length === 0) return null;
  return h('div', { class: 'card__foot' }, p.category && dataText('span', p.category, { class: 'home-card__category t-label t-strong' }), tagList(tags));
}

function tagList(tags: string[]): HTMLElement[] {
  const plates = tags.map((tag) => dataText('span', tag, { class: 'tag' }));
  if (plates.length <= TAGS_SHOWN + 1) return plates;
  const rest = plates.slice(TAGS_SHOWN);
  for (const plate of rest) plate.hidden = true;
  const label = `${rest.length} more tags`;
  const more = h('button', { class: 'home-card__more home-card__tags-more', type: 'button', 'aria-expanded': 'false' }, label);
  more.addEventListener('click', () => {
    const open = more.getAttribute('aria-expanded') !== 'true';
    for (const plate of rest) plate.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
    more.textContent = open ? 'Fewer tags' : label;
  });
  return [...plates, more];
}

/** The project's main link: its own icon, its label from the data and the mark of a link out. */
function mainLink(link: Link): HTMLElement {
  return h(
    'a',
    { class: 'btn btn--secondary home-card__go', href: link.href, rel: 'noopener noreferrer' },
    kitNode(linkIconSVG(linkIconName(link.kind, link.href), 'icon')),
    dataText('span', link.label),
    kitNode(pixelIcon('external')),
  );
}

/** Which clamped texts of a card do not fit their lines. Only reads, so it never forces a layout twice. */
export function measureClamps(card: HTMLElement): Array<{ text: HTMLElement; over: boolean }> {
  return [...card.querySelectorAll<HTMLElement>('.home-card__clamp:not(.is-open)')].map((text) => ({
    text,
    over: text.scrollHeight > text.clientHeight + 1,
  }));
}

/**
 * Puts a "Read all" button under every clamped text that does not fit its lines, and takes it
 * away again when the text fits (after a resize, for example). Only writes: measure first.
 */
export function applyClamps(measured: Array<{ text: HTMLElement; over: boolean }>): void {
  for (const { text, over } of measured) {
    const next = text.nextElementSibling;
    const button = next?.classList.contains('home-card__more') ? next : null;
    if (over && !button) text.after(readAll(text));
    if (!over && button) button.remove();
  }
}

function readAll(text: HTMLElement): HTMLButtonElement {
  const button = h('button', { class: 'home-card__more', type: 'button', 'aria-expanded': 'false' }, 'Read all');
  button.addEventListener('click', () => {
    const open = text.classList.toggle('is-open');
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Show less' : 'Read all';
  });
  return button;
}

function parentLink(parent: Project): HTMLElement {
  return dataText('a', parent.name, { class: 'link', href: projectHref(parent.id) });
}

/** The status note, with the parent's name in it turned into a link when given. */
function statusNote(note: string, parent: Project | null): HTMLElement {
  const at = parent ? findName(note, parent.name) : -1;
  if (!parent || at < 0) return dataText('span', note, { class: 'status-note' });
  const end = at + parent.name.length;
  return h(
    'span',
    { class: 'status-note', dir: 'auto' },
    note.slice(0, at),
    h('a', { class: 'link', href: projectHref(parent.id) }, note.slice(at, end)),
    note.slice(end),
  );
}

/** Where the name starts in the text, ignoring case; -1 when it is not there. */
function findName(text: string, name: string): number {
  if (!name) return -1;
  const lower = text.toLocaleLowerCase();
  // Lower-casing can change the length of some letters; then positions would not match.
  return lower.length === text.length ? lower.indexOf(name.toLocaleLowerCase()) : -1;
}
