// First screen: who the company is, and how much of what it makes can be used today.
// Text on the left reads on its own; the stage on the right holds the count, a few of the
// projects that can be used today (or are featured), and the rest as numbers by readiness.
// The stage is one element, so a richer scene from the kit can take its place.
import { groupByStatus, type Project, type Site, type StatusGroup } from '../../data';
import { dataText, h } from '../../dom';
import { createStatusChip, pixelNumberSVG } from '../../kit';
import { projectHref } from '../../router';
import { kitNode, prefersLessMotion, projectCount, projectIcon } from './parts';

// The first screen names a handful of projects; forty marks would be a wall, not a picture.
const PICKS_UP_TO = 8;
// A company name longer than this would take four or more lines at display size.
const DISPLAY_NAME_UP_TO = 28;

/** The numbers assemble once per visit, not on every return to the home page. */
let entered = false;

export interface HeroActions {
  /** Moves to the list of projects. */
  browse(): void;
  /** Moves to one readiness group in the list. */
  showGroup(key: string): void;
}

export function renderHero(site: Site, actions: HeroActions): HTMLElement {
  const { company, projects } = site;
  const thought = firstThought(company.about);
  const lead = company.tagline || thought;
  const about = company.tagline ? thought : '';

  const browse = h(
    'a',
    { class: 'btn btn--primary', href: '#projects' },
    projects.length === 1 ? 'See the project' : `See all ${projects.length} projects`,
  );
  browse.addEventListener('click', (event) => {
    event.preventDefault();
    actions.browse();
  });

  const entering = !entered && !prefersLessMotion();
  entered = true;

  return h(
    'section',
    { class: 'home-hero container', 'aria-labelledby': 'home-title' },
    h(
      'div',
      { class: 'home-intro' },
      dataText('h1', company.name, {
        id: 'home-title',
        class: company.name.length > DISPLAY_NAME_UP_TO ? 't-title' : 't-display',
        tabindex: '-1',
      }),
      lead && dataText('p', lead, { class: 'home-lead t-lead' }),
      about && dataText('p', about, { class: 'home-about t-body t-quiet' }),
      projects.length > 0 && h('div', { class: 'home-intro__action' }, browse),
    ),
    projects.length > 0 && stage(projects, entering, actions.showGroup),
  );
}

function stage(projects: Project[], entering: boolean, showGroup: (key: string) => void): HTMLElement {
  const shown = picks(projects);
  const more = projects.length - shown.length;
  const groups = groupByStatus(projects);
  return h(
    'div',
    { class: `home-stage${entering ? ' is-entering' : ''}` },
    countLine(projects, entering),
    h(
      'ul',
      { class: 'home-picks', 'aria-label': 'Projects to start with' },
      shown.map((p, i) =>
        h(
          'li',
          { style: `--i: ${i}` },
          h(
            'a',
            { class: 'home-pick mark-host', href: projectHref(p.id) },
            projectIcon(p, 'mark--s'),
            h(
              'span',
              { class: 'home-pick__text' },
              dataText('span', p.name, { class: 'home-pick__name' }),
              h('span', { class: 'home-pick__status t-label t-quiet' }, p.status.label),
            ),
          ),
        ),
      ),
    ),
    groups.length > 1 || more > 0
      ? h(
          'div',
          { class: 'home-tally' },
          more > 0 && h('p', { class: 't-label t-quiet' }, `And ${projectCount(more)} more, by readiness:`),
          h(
            'ul',
            { class: 'home-tally__groups', 'aria-label': 'All projects by readiness' },
            groups.map((group) => h('li', {}, groupButton(group, showGroup))),
          ),
        )
      : null,
  );
}

/**
 * Up to eight projects for the first screen: ready to use first (featured ones before the
 * rest), then featured ones that are not ready yet. With none of those, the first few.
 */
function picks(projects: Project[]): Project[] {
  const ready = projects.filter((p) => p.status.kind === 'released');
  const chosen = [
    ...ready.filter((p) => p.featured),
    ...ready.filter((p) => !p.featured),
    ...projects.filter((p) => p.featured && p.status.kind !== 'released'),
  ].slice(0, PICKS_UP_TO);
  return chosen.length > 0 ? chosen : projects.slice(0, 3);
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

/**
 * The first thought of the about text: its first sentence, or two when the first is too
 * short to say anything. Falls back to the whole first paragraph.
 */
function firstThought(about: string[]): string {
  const first = about[0] ?? '';
  if (!first || typeof Intl.Segmenter !== 'function') return first;
  const sentences = [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(first)]
    .map((s) => s.segment.trim())
    .filter(Boolean);
  if (sentences.length === 0) return first;
  return sentences[0].length < 60 && sentences[1] ? `${sentences[0]} ${sentences[1]}` : sentences[0];
}
