// One project in the list: what it does, who it is for, and whether it can be used today,
// readable without opening it. The whole card opens the project page.
//
// Every card is the same object on the same grid: one width, a height that follows its own
// text, and nothing cut off. A project the company wants to stand out (featured) is the same
// card raised off the page: an accent edge and a hard pixel shadow, the way the site's pixel
// things are lit. The list puts featured cards first in their group.
import type { Project } from '../../data';
import { dataText, h } from '../../dom';
import { createStatusChip } from '../../kit';
import { projectHref } from '../../router';
import { projectIcon } from './parts';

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
      ),
    ),
    summary && dataText('p', summary, { class: 'card__summary' }),
    p.audience && h('p', { class: 'card__audience' }, h('b', {}, 'For '), dataText('span', p.audience)),
    (p.category || tags.length > 0) &&
      h(
        'div',
        { class: 'card__foot' },
        p.category && dataText('span', p.category, { class: 'home-card__category t-label t-strong' }),
        tags.map((tag) => dataText('span', tag, { class: 'tag' })),
      ),
  );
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
