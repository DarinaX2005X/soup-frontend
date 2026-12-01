// First screen: the company itself. Name, what it does in one line, the first thought of
// its about text and one way on, to the projects. The text is centred over an empty layer
// that the kit's living pixel field fills; the text reads the same without it.
import type { Site } from '../../data';
import { dataText, h } from '../../dom';

// A company name longer than this would take four or more lines at display size.
const DISPLAY_NAME_UP_TO = 28;

export function renderHero(site: Site, browse: () => void): HTMLElement {
  const { company, projects } = site;
  const thought = firstThought(company.about);
  const lead = company.tagline || thought;
  const about = company.tagline ? thought : '';

  const action = h(
    'a',
    { class: 'btn btn--primary', href: '#projects' },
    projects.length === 1 ? 'See the project' : `See all ${projects.length} projects`,
  );
  action.addEventListener('click', (event) => {
    event.preventDefault();
    browse();
  });

  return h(
    'section',
    { class: 'home-hero', 'aria-labelledby': 'home-title' },
    h('div', { class: 'home-hero__field', 'aria-hidden': 'true' }),
    h(
      'div',
      { class: 'home-hero__text container' },
      dataText('h1', company.name, {
        id: 'home-title',
        class: company.name.length > DISPLAY_NAME_UP_TO ? 't-title' : 't-display',
        tabindex: '-1',
      }),
      lead && dataText('p', lead, { class: 'home-hero__lead t-lead' }),
      about && dataText('p', about, { class: 'home-hero__about t-body t-quiet' }),
      projects.length > 0 && h('div', { class: 'home-hero__action' }, action),
    ),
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
