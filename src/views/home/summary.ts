// The opening of the project list: how many projects can be used today, in pixel digits,
// then a strip that splits all projects by readiness. Each readiness under the strip leads
// to its group further down. Counts are always of all projects, not of the filtered list.
import { groupByStatus, type Project, type StatusGroup } from '../../data';
import { h } from '../../dom';
import { createStatusChip, pixelNumberSVG } from '../../kit';
import { kitNode, prefersLessMotion, projectCount } from './parts';

/** The digits assemble once per visit, not on every return to the home page. */
let entered = false;

export function renderSummary(projects: Project[], showGroup: (key: string) => void): HTMLElement {
  const entering = !entered && !prefersLessMotion();
  entered = true;
  const groups = groupByStatus(projects);
  return h(
    'div',
    { class: `home-summary${entering ? ' is-entering' : ''}` },
    countLine(projects, entering),
    groups.length > 1 &&
      h(
        'div',
        { class: 'home-strip', 'aria-hidden': 'true' },
        groups.map((g) => h('span', { class: 'home-strip__part', 'data-kind': g.kind, style: `--count: ${g.projects.length}` })),
      ),
    h(
      'ul',
      { class: 'home-tally', 'aria-label': 'Projects by readiness' },
      groups.map((group) => h('li', {}, groupButton(group, showGroup))),
    ),
  );
}

/** "2 of 4 projects ready to use today", with the leading number in pixel digits. */
function countLine(projects: Project[], entering: boolean): HTMLElement {
  const total = projects.length;
  const ready = projects.filter((p) => p.status.kind === 'released').length;
  let number = ready;
  let words = `of ${projectCount(total)} ready to use today`;
  if (ready === 0) {
    number = total;
    words = total === 1 ? 'project, not ready to use yet' : 'projects, none ready to use yet';
  } else if (ready === total) {
    words = total === 1 ? 'project, ready to use today' : 'projects, all ready to use today';
  }
  return h(
    'p',
    { class: 'home-count' },
    h('span', { class: 'home-count__number t-display' }, kitNode(pixelNumberSVG(number, { className: entering ? 'is-entering' : '' }))),
    h('span', { class: 'home-count__words t-heading' }, words),
  );
}

/** A readiness and its count; it leads to that group in the list. */
function groupButton(group: StatusGroup, showGroup: (key: string) => void): HTMLElement {
  const button = h(
    'button',
    { class: 'home-tally__group', type: 'button' },
    createStatusChip(group),
    h('span', { class: 'home-tally__count t-label t-num' }, String(group.projects.length)),
  );
  button.addEventListener('click', () => showGroup(group.key));
  return button;
}
