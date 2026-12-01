// One project in the list: what it does, who it is for, and whether it can be used today,
// readable without opening it. The whole card opens the project page.
import type { Project } from '../../data';
import { dataText, h } from '../../dom';
import { createStatusChip } from '../../kit';
import { projectHref } from '../../router';
import { projectIcon } from './parts';

/** wide: a featured card that takes a whole row on large screens. */
export function projectCard(p: Project, parent: Project | null, wide = false): HTMLElement {
  const summary = p.summary || p.tagline;
  // A tag that only repeats the category adds nothing next to it.
  const tags = p.tags.filter((tag) => tag.toLocaleLowerCase() !== p.category.toLocaleLowerCase());
  return h(
    'article',
    { class: `card${p.featured ? ' card--featured' : ''}${wide ? ' home-card--wide' : ''}` },
    h(
      'div',
      { class: 'card__head' },
      projectIcon(p, p.featured ? '' : 'mark--m'),
      h(
        'div',
        { class: 'card__titles' },
        h('h3', { class: 'card__name home-card__name' }, dataText('a', p.name, { class: 'card__link', href: projectHref(p.id) })),
        h(
          'div',
          { class: 'status-line' },
          createStatusChip(p.status),
          p.statusNote && dataText('span', p.statusNote, { class: 'status-note' }),
        ),
        parent &&
          h(
            'p',
            { class: 'home-card__part t-label t-quiet' },
            'Part of ',
            dataText('a', parent.name, { class: 'link', href: projectHref(parent.id) }),
          ),
      ),
    ),
    h(
      'div',
      { class: 'home-card__body' },
      summary && dataText('p', summary, { class: 'card__summary home-card__summary' }),
      p.audience &&
        h('p', { class: 'card__audience home-card__audience' }, h('b', {}, 'For '), dataText('span', p.audience)),
      (p.category || tags.length > 0) &&
        h(
          'div',
          { class: 'card__foot' },
          p.category && dataText('span', p.category, { class: 'home-card__category t-label t-strong' }),
          tags.map((tag) => dataText('span', tag, { class: 'tag' })),
        ),
    ),
  );
}
