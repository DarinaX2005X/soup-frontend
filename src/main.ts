import './views/views.css';
import { findProject, loadSite, type Site } from './data';
import type { View } from './dom';
import { startRouter, type Route } from './router';
import { renderHome } from './views/home';
import { renderLoadError, renderNotFound } from './views/message';
import { renderProject } from './views/project';

const app = document.getElementById('app')!;

function renderRoute(site: Site, route: Route): View {
  if (route.name === 'home') return renderHome(site);
  const project = route.name === 'project' ? findProject(site, route.id) : null;
  return project ? renderProject(site, project) : renderNotFound();
}

function show(view: View, moveFocus: boolean): void {
  app.replaceChildren(view.content);
  document.title = view.title;
  if (moveFocus) {
    // After navigation, start reading at the new page's heading, as a full page load would.
    scrollTo(0, 0);
    app.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }
}

async function main(): Promise<void> {
  const result = await loadSite();
  if (!result.ok) {
    show(renderLoadError(result.error), false);
    document.documentElement.dataset.state = 'error';
    return;
  }

  let firstRender = true;
  startRouter((route) => {
    show(renderRoute(result.site, route), !firstRender);
    firstRender = false;
  });
  // Marks the page as rendered for the gate script and tests.
  document.documentElement.dataset.state = 'ready';
}

main();
