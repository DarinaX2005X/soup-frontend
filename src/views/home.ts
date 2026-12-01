// Home: the first screen says who the company is and how much of its work can be used
// today; below it every project, grouped by readiness, readable without a click.
import type { Site } from '../data';
import { h, type View } from '../dom';
import { renderHero } from './home/hero';
import { renderProjectList } from './home/list';
import { prefersLessMotion } from './home/parts';
import { keepPlace, restorePlace } from './home/place';
import './home/home.css';

export function renderHome(site: Site): View {
  const list = renderProjectList(site);
  const browse = () => {
    list.section.scrollIntoView({ behavior: prefersLessMotion() ? 'auto' : 'smooth', block: 'start' });
    list.section.focus({ preventScroll: true });
  };
  const hero = renderHero(site, { browse, showGroup: list.showGroup });
  const content = h('main', { class: 'home', id: 'main' }, hero, list.section);
  keepPlace(content);
  restorePlace(content);
  return { title: site.company.name || 'Projects', content };
}
