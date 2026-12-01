// One project in the list: what it does, who it is for, and whether it can be used today,
// readable without opening it. The whole card opens the project page.
//
// Every card is the same object on the same grid: one width and a height that follows its
// own text. The name is never cut. A summary or audience far longer than a card should hold
// stops after a few lines, and a "Read all" button under it opens the rest in place
// (masonry.ts decides where), so every word can still be read on the home page.
//
// A project the company puts forward (featured: a field of the data) comes first in its group,
// takes the whole row, says "Featured" under its status and sets its name and summary larger
// (.card--featured in the kit). No frame or shadow of its own: an outline means keyboard focus.
import type { Project } from '../../data';
import { dataText, h } from '../../dom';
import { createStatusChip, pixelIcon } from '../../kit';
import { projectHref } from '../../router';
import { kitNode, projectIcon } from './parts';

export function projectCard(p: Project, parent: Project | null): HTMLElement {
  const summary = p.summary || p.tagline;
  // A tag that only repeats the category adds nothing next to it.
  const tags = p.tags.filter((tag) => tag.toLocaleLowerCase() !== p.category.toLocaleLowerCase());
  // A note like "Part of Soup CLI, in beta" already names the parent: the name in it
  // becomes the link instead of a second line that says the same.
  const noteNamesParent = Boolean(parent && findName(p.statusNote, parent.name) >= 0);
  return h(
    'article',
    { class: `card home-card${p.featured ? ' card--featured' : ''}` },
    h(
      'div',
      { class: 'card__head' },
      projectIcon(p, 'mark--m'),
      h(
        'div',
        { class: 'card__titles' },
        h('h4', { class: 'card__name' }, dataText('a', p.name, { class: 'card__link', href: projectHref(p.id) })),
        h(
          'div',
          { class: 'status-line' },
          createStatusChip(p.status),
          p.statusNote && statusNote(p.statusNote, noteNamesParent ? parent : null),
        ),
        parent &&
          !noteNamesParent &&
          h('p', { class: 'home-card__part t-label t-quiet' }, 'Part of ', parentLink(parent)),
        p.featured && h('p', { class: 'home-card__featured t-label t-strong' }, kitNode(pixelIcon('star')), 'Featured'),
      ),
    ),
    // The text of the card; on a card that spans the row it stands beside the head.
    (summary || p.audience || p.category || tags.length > 0) &&
    h(
      'div',
      { class: 'home-card__body' },
      summary && dataText('p', summary, { class: 'card__summary home-card__clamp' }),
      p.audience && h('p', { class: 'card__audience home-card__clamp home-card__clamp--short' }, h('b', {}, 'For '), dataText('span', p.audience)),
      (p.category || tags.length > 0) &&
        h(
          'div',
          { class: 'card__foot' },
          p.category && dataText('span', p.category, { class: 'home-card__category t-label t-strong' }),
          tagList(tags),
        ),
    ),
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

// A card shows a few tags; the others are one press away, so twelve long tags do not turn
// the card into a column of plates.
const TAGS_SHOWN = 4;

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
