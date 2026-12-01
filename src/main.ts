import './styles/main.css';
import './shell/shell.css';
import { findProject, loadSite, type LoadError, type Site } from './data';
import { h, type View } from './dom';
import { startPixelField, type PixelField } from './kit';
import { startRouter, type Route } from './router';
import { createEmptyGround, createFooter } from './shell/footer';
import { createHeader } from './shell/header';
import { changeScreen, settle, takeArrival, watchNavigation, wireSkipLink } from './shell/navigation';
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
  const { company } = site;
  const contact = company.email || company.links.length > 0;
  const header = createHeader(company, {
    projects: site.projects.length > 0,
    contact: contact ? { id: 'contact', label: 'Contact' } : company.about.length > 0 ? { id: 'about', label: 'About' } : null,
  });
  app.after(createFooter(site));
  describeSite(site);
  startField(company.name);
  watchNavigation();

  let shownProject: string | null = null;
  let firstRender = true;
  // Every route change gets a number. A change that is drawn later than a newer one (inside
  // a screen change that was still waiting for its turn) draws nothing.
  let latest = 0;
  startRouter((route) => {
    const view = renderRoute(site, route);
    const projectId = route.name === 'project' && findProject(site, route.id) ? route.id : null;
    const mine = ++latest;
    const draw = () => {
      if (mine !== latest) return false;
      show(view, company.name);
      header.setHome(route.name === 'home');
      return true;
    };

    if (firstRender) {
      draw();
      firstRender = false;
    } else {
      const arrival = takeArrival();
      changeScreen(() => {
        if (!draw()) return;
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
  createHeader(null);
  const ground = createEmptyGround();
  app.after(ground);
  const view = renderLoadError(error, async () => {
    const again = await loadSite();
    if (!again.ok) return again.error;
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
  const skip = document.querySelector<HTMLAnchorElement>('.skip-link');
  if (skip) wireSkipLink(skip, app);
  const result = await loadSite();
  if (result.ok) startSite(result.site);
  else showLoadError(result.error);
}

main();
