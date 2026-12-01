// First screen: who the company is, and how much of what it makes can be used today.
// Under the count stand the projects themselves, sorted by readiness, so the number can
// be checked by eye.
import { groupByStatus, type Project, type Site, type StatusGroup } from '../../data';
import { dataText, h } from '../../dom';
import { createStatusChip, pixelNumberSVG } from '../../kit';
import { projectHref } from '../../router';
import { kitNode, prefersLessMotion, projectCount, projectIcon } from './parts';

// Names stand beside the marks while they fit; above that the marks alone make the family
// picture and each one still names its project to screen readers and on hover.
const NAMED_UP_TO = 12;
const LARGE_MARKS_UP_TO = 6;
// A company name longer than this would take four or more lines at display size.
const DISPLAY_NAME_UP_TO = 28;
// With one or two projects the list right below already shows them all.
const SHELF_FROM = 3;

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
    projects.length > 0 && countLine(projects, entering),
    projects.length >= SHELF_FROM && shelf(projects, entering, actions.showGroup),
  );
}

/**
 * Every project's mark, standing on a floor coloured by its readiness. Each readiness takes
 * width in proportion to how many projects have it, so the picture is the count.
 */
function shelf(projects: Project[], entering: boolean, showGroup: (key: string) => void): HTMLElement {
  const named = projects.length <= NAMED_UP_TO;
  const size = projects.length <= LARGE_MARKS_UP_TO ? 'mark--m' : 'mark--s';
  let order = 0;

  return h(
    'ul',
    { class: `home-shelf${entering ? ' is-entering' : ''}`, 'aria-label': 'Projects by readiness' },
    groupByStatus(projects).map((group) =>
      h(
        'li',
        { class: 'home-shelf__group', 'data-kind': group.kind, style: `--count: ${group.projects.length}` },
        h(
          'ul',
          { class: `home-shelf__items${named ? ' home-shelf__items--named' : ''}` },
          group.projects.map((p) =>
            h(
              'li',
              { style: `--i: ${Math.min(order++, 16)}` },
              h(
                'a',
                { class: 'home-shelf__item mark-host', href: projectHref(p.id), title: named ? null : p.name },
                projectIcon(p, size),
                dataText('span', p.name, { class: named ? 'home-shelf__name' : 'visually-hidden' }),
              ),
            ),
          ),
        ),
        groupButton(group, showGroup),
      ),
    ),
  );
}

/** The readiness word under its floor; it leads to that group in the list. */
function groupButton(group: StatusGroup, showGroup: (key: string) => void): HTMLElement {
  const button = h(
    'button',
    { class: 'home-shelf__label', type: 'button' },
    createStatusChip(group),
    h('span', { class: 'home-shelf__count t-label t-num' }, projectCount(group.projects.length)),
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
