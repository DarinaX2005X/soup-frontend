import './styles/main.css';
import './shell/shell.css';
import { findProject, loadSite, type LoadError, type Site } from './data';
import { h, type View } from './dom';
import { startPixelField, type PixelField } from './kit';
import { startRouter, type Route } from './router';
import { createEmptyGround, createFooter } from './shell/footer';
import { createHeader } from './shell/header';
import { changeScreen, createSkipLink, settle, takeArrival, watchNavigation } from './shell/navigation';
import { renderHome } from './views/home';
import { renderLoadError, renderNotFound } from './views/message';
import { renderProject } from './views/project';

const app = document.getElementById('app')!;
const root = document.documentElement;

// The point where the kit's living background of the whole page is mounted: one fixed layer
// behind every screen, including the one shown when the data did not load.
const backdrop = h('div', { class: 'site-backdrop', 'aria-hidden': 'true' });
document.body.prepend(backdrop);
let field: PixelField | null = null;

/** One field for the site; it is started again only when the company becomes known. */
function startField(companyName: string): void {
  field?.stop();
  field = startPixelField(backdrop, { companyName });
}

function renderRoute(site: Site, route: Route): View {
  if (route.name === 'home') return renderHome(site);
  if (route.name === 'not-found') return renderNotFound(site);
  const project = findProject(site, route.id);
  return project ? renderProject(site, project) : renderNotFound(site, route.id);
}

/** "Soup CLI | Soup" on a project page, just the company name on home. */
function pageTitle(title: string, companyName: string): string {
  if (!companyName || title === companyName) return title || companyName;
  return title ? `${title} | ${companyName}` : companyName;
}

function show(view: View, companyName: string): void {
  app.replaceChildren(view.content);
  document.title = pageTitle(view.title, companyName);
}

/** The description for link previews and search, from the data when it has one. */
function describeSite(site: Site): void {
  const text = site.company.tagline || site.company.about[0];
  if (text) document.querySelector('meta[name="description"]')?.setAttribute('content', text);
}

function startSite(site: Site): void {
  const header = createHeader(site.company);
  document.body.prepend(createSkipLink(app), header.element);
  app.after(createFooter(site));
  describeSite(site);
  startField(site.company.name);
  watchNavigation();

  let shownProject: string | null = null;
  let firstRender = true;
  startRouter((route) => {
    const view = renderRoute(site, route);
    const projectId = route.name === 'project' && findProject(site, route.id) ? route.id : null;
    const draw = () => {
      show(view, site.company.name);
      header.setHome(route.name === 'home');
    };

    if (firstRender) {
      draw();
      firstRender = false;
    } else {
      const arrival = takeArrival();
      changeScreen(() => {
        draw();
        settle(arrival, app);
        field?.redraw();
      }, shownProject, projectId);
    }
    shownProject = projectId;
  });
  // Marks the page as rendered for the gate script and tests.
  root.dataset.state = 'ready';
}

function showLoadError(error: LoadError): void {
  const header = createHeader(null);
  const ground = createEmptyGround();
  document.body.prepend(header.element);
  app.after(ground);
  const view = renderLoadError(error, async () => {
    const again = await loadSite();
    if (!again.ok) return again.error;
    header.element.remove();
    ground.remove();
    startSite(again.site);
    settle({ kind: 'forward' }, app); // the button that had focus is gone; start at the heading
    return null;
  });
  show(view, '');
  startField('');
  root.dataset.state = 'error';
}

async function main(): Promise<void> {
  const result = await loadSite();
  if (result.ok) startSite(result.site);
  else showLoadError(result.error);
}

main();
