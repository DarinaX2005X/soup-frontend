// Screens without project content: unknown address and site.json that could not be read.
import type { LoadError } from '../data';
import { h, type View } from '../dom';

export function renderNotFound(): View {
  return {
    title: 'Page not found',
    content: h(
      'main',
      {},
      h('h1', { tabindex: '-1' }, 'Page not found'),
      h('p', {}, 'There is no project at this address. It may have been renamed or removed.'),
      h('p', {}, h('a', { href: '#/' }, 'See all projects')),
    ),
  };
}

const LOAD_ERRORS: Record<LoadError, string> = {
  network: 'The content could not be loaded. Check your connection and try again.',
  missing: 'The content file of this site was not found on the server.',
  broken: 'The content file of this site is damaged and cannot be read.',
};

export function renderLoadError(error: LoadError): View {
  const retry = h('button', { type: 'button' }, 'Try again');
  retry.addEventListener('click', () => location.reload());
  return {
    title: 'Content unavailable',
    content: h(
      'main',
      {},
      h('h1', { tabindex: '-1' }, 'The content is unavailable'),
      h('p', {}, LOAD_ERRORS[error]),
      h('p', {}, retry),
    ),
  };
}
