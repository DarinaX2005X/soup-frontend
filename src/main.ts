import './styles/main.css';
import './shell/shell.css';
import { findProject, loadSite, type LoadError, type Site } from './data';
import { h, nextFrame, screenSignal, startScreen, type View } from './dom';
import { startPixelField, startPointerLight, type PixelField } from './kit';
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

/** One field for the site; it is started again when the data comes after a failed load. */
function startField(): void {
  field?.stop();
  field = startPixelField(backdrop);
}

// The pointer lights the edges of cards, tiles, chips and fields it passes over: one
// listener for the whole site.
startPointerLight();

function renderRoute(site: Site, route: Route, first: boolean): View {
  // The first screen of a visit builds the list of projects over its first frames.
  if (route.name === 'home') return renderHome(site, { progressive: first });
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
  document.getElementById('loading')?.remove();
  app.hidden = false;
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
  describeSite(site);
  startField();
  watchNavigation();

  let firstRender = true;
  startRouter((route) => {
    // What the screen on the page started lets go once this one has replaced it.
    const endPrevious = startScreen();
    const view = renderRoute(site, route, firstRender);
    const draw = () => {
      show(view, company.name);
      view.shown?.();
      endPrevious();
      header.setHome(route.name === 'home');
    };
    if (firstRender) {
      draw();
      firstRender = false;
      // The footer, far down the page, comes after the first screen and the list are drawn.
      // Then the page is marked as rendered for the gate script and tests. A footer that
      // cannot be drawn is reported, and the page still counts as drawn.
      void (view.ready ?? Promise.resolve())
        .then(nextFrame)
        .then(() => app.after(createFooter(site)))
        .catch(reportError)
        .finally(() => {
          root.dataset.state = 'ready';
          field?.redraw();
        });
      return;
    }
    const arrival = takeArrival();
    changeScreen(() => {
      draw();
      settle(arrival, app);
      field?.redraw();
    });
  });
}

function showLoadError(error: LoadError): void {
  const endPrevious = startScreen();
  createHeader(null);
  // The ground belongs to this screen: it goes, and stops watching, when the site comes.
  const ground = createEmptyGround(screenSignal());
  app.after(ground);
  const view = renderLoadError(error, async () => {
    const again = await loadSite();
    if (!again.ok) return again.error;
    ground.remove();
    if (!start(again.site)) return null;
    settle({ kind: 'forward' }, app); // the button that had focus is gone; start at the heading
    return null;
  });
  show(view, '');
  endPrevious();
  startField();
  root.dataset.state = 'error';
}

/** Draws the site; data it could not draw gets the error screen. True when the site is up. */
function start(site: Site): boolean {
  try {
    startSite(site);
    return true;
  } catch (error) {
    // Data the site could not draw: say so with a way to try again, never a frozen "Loading".
    reportError(error);
    document.querySelector('.site-footer')?.remove();
    showLoadError('broken');
    return false;
  }
}

async function main(): Promise<void> {
  const skip = document.querySelector<HTMLAnchorElement>('.skip-link');
  if (skip) wireSkipLink(skip, app);
  const result = await loadSite();
  if (!result.ok) showLoadError(result.error);
  else start(result.site);
}

main().catch((error) => {
  // Nothing may leave the page on "Loading" with no way on.
  reportError(error);
  if (!root.dataset.state) showLoadError('broken');
});
