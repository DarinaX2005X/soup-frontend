// First screen: the company itself. Its name, very large and made of pixels (the kit's
// attachPixelName: the h1 keeps its text, the pixels are drawn over its own letters and the
// pointer pushes them aside like water), what it does in one line (the tagline), the first
// thought of its about text, which says the same in plainer words, and one way on, to the
// projects. The rest of the about text is in the footer (splitAbout), so the first screen and
// the footer never say the same thing twice. The living pixel field behind the page
// (src/kit/pixelField.ts) reads the marks on this section: light around it, waves along its
// bottom, a clear field under the text. The text reads the same without any of it.
import { splitAbout, type Site } from '../../data';
import { dataText, h, screenSignal, whenGone } from '../../dom';
import { attachPixelName, heroFit } from '../../kit';

export function renderHero(site: Site, browse: () => void): HTMLElement {
  const { company, projects } = site;
  const { thought } = splitAbout(company.about);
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

  // The kit sizes the name (a short one larger, a long one on a few lines) before it is
  // painted; where the letters come out too small to hold pixels it stays plain text.
  const title = dataText('h1', company.name, { id: 'home-title', class: 'hero-name', tabindex: '-1' });
  const name = attachPixelName(title, { variant: 'hero', fit: heroFit });
  // Its listeners on the window, observers and animation loop end with the screen.
  whenGone(screenSignal(), () => name.stop());

  return h(
    'section',
    { class: 'home-hero', 'aria-labelledby': 'home-title', 'data-field': 'loud' },
    h(
      'div',
      { class: 'container home-hero__inner' },
      title,
      // The field stays clear only around the words under the name.
      h(
        'div',
        { class: 'home-hero__text', 'data-field': 'calm' },
        lead && dataText('p', lead, { class: 'home-hero__lead t-lead' }),
        about && dataText('p', about, { class: 'home-hero__about t-body t-quiet' }),
        projects.length > 0 && h('div', { class: 'home-hero__action' }, action),
      ),
    ),
  );
}
