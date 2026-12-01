// The opening of the project list: one block per readiness that occurs in the data, with
// how many projects have it and what that means for someone who wants to use them. Each
// block leads to its group further down. An unknown status is shown as given, with its
// count and no invented explanation. Counts are of all projects, not of the filtered list.
import { groupByStatus, type Project, type StatusGroup, type StatusKind } from '../../data';
import { h } from '../../dom';
import { createStatusChip, pixelNumberSVG } from '../../kit';
import { desktopSpans, kitNode, prefersLessMotion } from './parts';

// What a readiness means, in the words of someone deciding whether to try a project.
const MEANING: Partial<Record<StatusKind, (one: boolean) => string>> = {
  released: (one) => `You can start using ${one ? 'it' : 'them'} today.`,
  beta: (one) => `${one ? 'It works, but is' : 'They work, but are'} still being tested and may change.`,
  in_development: () => 'Still being built, not ready to use yet.',
  archived: () => 'No longer worked on. Kept here for reference.',
};

/** The digits assemble once per visit, not on every return to the home page. */
let entered = false;

export function renderSummary(projects: Project[], showGroup: (key: string) => void): HTMLElement {
  const entering = !entered && !prefersLessMotion();
  entered = true;
  const groups = groupByStatus(projects);
  return h(
    'ul',
    { class: 'grid home-states', 'aria-label': 'Projects by readiness' },
    groups.map((group, i) =>
      h(
        'li',
        {
          // Up to four side by side; more go three to a row with the last ones widened.
          'data-desk': String(groups.length <= 4 ? 12 / groups.length : desktopSpans(groups.length)[i]),
          'data-tablet': groups.length % 2 === 1 && i === groups.length - 1 ? '8' : '4',
        },
        stateBlock(group, entering, showGroup),
      ),
    ),
  );
}

function stateBlock(group: StatusGroup, entering: boolean, showGroup: (key: string) => void): HTMLElement {
  const count = group.projects.length;
  const meaning = MEANING[group.kind]?.(count === 1);
  // The status leads; the count follows it together with the word it counts, so
  // "1 project" never reads as step one.
  const button = h(
    'button',
    { class: 'px home-state', type: 'button' },
    h(
      'span',
      { class: 'home-state__head' },
      createStatusChip(group),
      h(
        'span',
        { class: 'home-state__count t-subheading' },
        kitNode(pixelNumberSVG(count, { className: entering ? 'is-entering' : '' })),
        count === 1 ? ' project' : ' projects',
      ),
    ),
    meaning && h('span', { class: 'home-state__meaning t-body' }, meaning),
  );
  button.addEventListener('click', () => showGroup(group.key));
  return button;
}
