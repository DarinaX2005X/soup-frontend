// The head of one readiness group in the list: a band across the whole width that stands
// between the groups like a pause. The picture of the readiness stands large on a strip of
// pixel ground and the living field of the page glows up from that ground behind it, the way
// the footer stands in its dawn; beside it the readiness in words, how many projects are in
// it and what that readiness means for someone who wants to use them.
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
  other: (one) =>
    `The company gives ${one ? 'its status' : 'their status'} in its own words, so it is not known how ready ${one ? 'it is' : 'they are'}. Open ${one ? 'it' : 'a project'} to see its links.`,
};

export function groupHead(group: StatusGroup, headingId: string): HTMLElement {
  const count = group.projects.length;
  const meaning = MEANING[group.kind]?.(count === 1);
  return h(
    'div',
    { class: 'home-group__head' },
    h(
      'div',
      { class: 'home-group__stage', 'aria-hidden': 'true' },
      // The field reads data-field from the page: a dawn rises from the ground behind the
      // picture (the glow's box is the picture's), and it clears around the words, so they
      // always stand on a calm field.
      h('span', { class: 'home-group__dawn', 'data-field': 'horizon' }),
      kitNode(statePictureSVG(group.kind, { className: 'home-group__pic' })),
    ),
    h(
      'div',
      { class: 'home-group__text', 'data-field': 'calm' },
      h(
        'div',
        { class: 'home-group__line' },
        dataText('h3', group.label, { class: 'home-group__title', id: headingId }),
        h('p', { class: 'home-group__count t-body t-quiet' }, projectCount(count)),
      ),
      meaning && h('p', { class: 'home-group__meaning t-reading' }, meaning),
    ),
  );
}
