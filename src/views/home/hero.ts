// First screen: the company itself. Name, what it does in one line, the first thought of
// its about text and one way on, to the projects. The text is centred; the living pixel
// field behind the page (src/kit/pixelField.ts) reads the marks on this section: loud light
// around it, a clear field under the text. The text reads the same without it.
import type { Site } from '../../data';
import { dataText, h } from '../../dom';
import { revealText } from '../../kit';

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

  const title = dataText('h1', company.name, {
    id: 'home-title',
    class: company.name.length > DISPLAY_NAME_UP_TO ? 't-title' : 't-display',
    tabindex: '-1',
  });
  revealOnce(title);

  return h(
    'section',
    { class: 'home-hero', 'aria-labelledby': 'home-title', 'data-field': 'loud' },
    h(
      'div',
      { class: 'container' },
      // Only as wide as the text, so the field stays loud on both sides of it.
      h(
        'div',
        { class: 'home-hero__text', 'data-field': 'calm' },
        title,
        lead && dataText('p', lead, { class: 'home-hero__lead t-lead' }),
        about && dataText('p', about, { class: 'home-hero__about t-body t-quiet' }),
        projects.length > 0 && h('div', { class: 'home-hero__action' }, action),
      ),
    ),
  );
}

/** The name assembles from pixels the first time home is shown in a visit, not on every return. */
let revealed = false;
function revealOnce(title: HTMLElement): void {
  if (revealed) return;
  revealed = true;
  let tries = 0;
  // The screen is drawn right after it is built, or after a view transition; wait for that.
  const go = () => {
    if (title.isConnected) void revealText(title, { delay: 120 });
    else if (++tries < 60) requestAnimationFrame(go);
  };
  requestAnimationFrame(go);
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
