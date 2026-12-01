// Screens without project content: an address that leads nowhere, and a site.json that
// could not be loaded. They stand in the same world as the rest of the site: the empty
// tile with a pixel question mark in place of a project's mark, a heading, one plain
// explanation and one action.

import { similarProjects, type LoadError, type Site } from '../data';
import { dataText, h, type View } from '../dom';
import { createProjectMark, emptyMarkSVG, pixelIcon, statePictureSVG } from '../kit';
import { homeHref, projectHref } from '../router';
import { kitElement } from '../shell/kitDom';

/** An address that is not a route, or a project id that is not in the data. */
export function renderNotFound(site: Site, missingProjectId: string | null = null): View {
  const suggestions = missingProjectId ? similarProjects(site, missingProjectId) : [];
  const title = missingProjectId ? 'There is no project at this address' : 'This page does not exist';
  return {
    title: missingProjectId ? 'Project not found' : 'Page not found',
    content: message({
      title,
      picture: statePictureSVG('not-found', { className: 'pic--l message__pic' }),
      text: missingProjectId
        ? 'It may have been renamed or removed. Every project is listed on the home page.'
        : 'The address may have a typo in it. Every project is listed on the home page.',
      action: h('a', { class: 'btn btn--primary', href: homeHref() }, kitElement(pixelIcon('back')), 'All projects'),
      more:
        suggestions.length > 0 &&
        h(
          'section',
          { class: 'message__more', 'aria-labelledby': 'message-more' },
          h('h2', { class: 't-subheading', id: 'message-more' }, suggestions.length === 1 ? 'Perhaps you meant this one' : 'Perhaps you meant one of these'),
          h(
            'ul',
            { class: 'message__list' },
            suggestions.map((p) =>
              h(
                'li',
                { class: 'message__item mark-host' },
                createProjectMark(p.id, p.name, { className: 'mark--s' }),
                dataText('a', p.name, { class: 'link t-body t-strong', href: projectHref(p.id) }),
              ),
            ),
          ),
        ),
    }),
  };
}

const LOAD_ERRORS: Record<LoadError, string> = {
  network: 'The connection to the server dropped before the projects arrived. Check that you are online and try again.',
  missing: 'The server did not find the file with the list of projects. Try again in a moment.',
  broken: 'The file with the list of projects arrived damaged, so this page cannot show it. Try again in a moment.',
};

/**
 * site.json could not be read. "Try again" loads it again in place: `onRetry` resolves null
 * when the site loaded (the caller then draws it instead of this screen), or the new error,
 * and then the button comes back and the page says so.
 */
export function renderLoadError(error: LoadError, onRetry: () => Promise<LoadError | null>): View {
  const text = h('p', { class: 't-lead t-quiet t-reading' }, LOAD_ERRORS[error]);
  const status = h('p', { class: 'message__status t-label', role: 'status' });
  const retry = h('button', { type: 'button', class: 'btn btn--primary' }, 'Try again');

  const answer = (failed: LoadError | null) => {
    if (!failed) return; // the site is being drawn instead of this screen
    text.textContent = LOAD_ERRORS[failed];
    retry.removeAttribute('aria-disabled');
    retry.textContent = 'Try again';
    status.textContent = 'Still not loaded. You can try again later.';
  };
  retry.addEventListener('click', () => {
    if (retry.getAttribute('aria-disabled') === 'true') return;
    retry.setAttribute('aria-disabled', 'true');
    retry.textContent = 'Trying again…';
    status.textContent = '';
    // A try that fails in an unexpected way is reported, and the button comes back.
    void onRetry()
      .catch((error: unknown) => {
        reportError(error);
        return 'broken' as const;
      })
      .then(answer)
      .catch(reportError);
  });

  return {
    title: 'Projects did not load',
    content: message({ title: 'The projects could not be loaded', text, action: retry, more: status }),
  };
}

function message(parts: {
  title: string;
  text: string | HTMLElement;
  action: HTMLElement;
  more?: Node | false;
  picture?: string;
}): HTMLElement {
  return h(
    'main',
    { class: 'container message' },
    kitElement(parts.picture ?? emptyMarkSVG({ className: 'mark--xl message__mark' })),
    h(
      'div',
      { class: 'message__body' },
      h('h1', { class: 't-title', tabindex: '-1' }, parts.title),
      typeof parts.text === 'string' ? h('p', { class: 't-lead t-quiet t-reading' }, parts.text) : parts.text,
      h('div', { class: 'cluster message__actions' }, parts.action),
      parts.more,
    ),
  );
}
