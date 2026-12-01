// Home: the first screen says who the company is; under it every project, grouped by
// readiness with what each readiness means, readable without a click.
import type { Site } from '../data';
import { h, type View } from '../dom';
import { renderHero } from './home/hero';
import { renderProjectList } from './home/list';
import { layoutCardsNow } from './home/masonry';
import { prefersLessMotion } from './home/parts';
import './home/home.css';

export function renderHome(site: Site, options: { progressive?: boolean } = {}): View {
  const list = renderProjectList(site, options);
  const browse = () => {
    list.section.scrollIntoView({ behavior: prefersLessMotion() ? 'auto' : 'smooth', block: 'start' });
    list.section.focus({ preventScroll: true });
  };
  const hero = renderHero(site, browse);
  const content = h('main', { class: 'home', id: 'main' }, hero, list.section);
  // A list drawn at once is laid out before the page is scrolled back to where it was left.
  return { title: site.company.name || 'Projects', content, ready: list.ready, shown: layoutCardsNow };
}
