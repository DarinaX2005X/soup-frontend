// The head of one readiness group in the list: its picture, the readiness in words, how many
// projects are in it and what that readiness means for someone who wants to use them.
// A status the site has no word for is shown as given, with a neutral line saying so.
import type { StatusGroup, StatusKind } from '../../data';
import { dataText, h } from '../../dom';
import { statePictureSVG } from '../../kit';
import { kitNode, projectCount } from './parts';

// What a readiness means, in the words of someone deciding whether to try a project.
const MEANING: Partial<Record<StatusKind, (one: boolean) => string>> = {
  released: (one) => `Finished and available. You can start using ${one ? 'it' : 'them'} today.`,
  beta: (one) => `You can try ${one ? 'it' : 'them'} already, but ${one ? 'it is' : 'they are'} still being tested and may change.`,
  in_development: (one) => `Still being built, so ${one ? 'it is' : 'they are'} not ready to use yet.`,
  archived: (one) => `No longer worked on. ${one ? 'It stays' : 'They stay'} here for reference.`,
  other: (one) => (one ? 'This is the status as the company gives it.' : 'Each status is shown as the company gives it.'),
};

export function groupHead(group: StatusGroup, headingId: string): HTMLElement {
  const count = group.projects.length;
  // Several different statuses in the group: each card names its own.
  const meaning = MEANING[group.kind]?.(group.kind === 'other' ? new Set(group.projects.map((p) => p.status.key)).size === 1 : count === 1);
  return h(
    'div',
    // The pixel field draws this state's picture large under the head where there is room
    // (home.css says where: --field-picture).
    { class: 'home-group__head', 'data-field': 'picture', 'data-picture': group.kind },
    kitNode(statePictureSVG(group.kind, { className: 'home-group__pic' })),
    h(
      'div',
      { class: 'home-group__text' },
      h(
        'div',
        { class: 'home-group__line' },
        dataText('h3', group.label, { class: 'home-group__title t-heading', id: headingId }),
        h('p', { class: 'home-group__count t-body t-quiet' }, projectCount(count)),
      ),
      meaning && h('p', { class: 'home-group__meaning t-body t-reading' }, meaning),
    ),
  );
}
