// Hash routes, because the judges' static server has no rewrites:
//   #/                   home (optional query: #/?q=cli&status=beta)
//   #/projects/<id>      one project
// A hash that does not start with "#/" is an in-page anchor (e.g. a skip link) and is not a route.

export type Route =
  | { name: 'home'; params: URLSearchParams }
  | { name: 'project'; id: string }
  | { name: 'not-found' };

export function parseHash(hash: string): Route | null {
  if (hash === '' || hash === '#') return { name: 'home', params: new URLSearchParams() };
  if (!hash.startsWith('#/')) return null;

  const [path, query = ''] = hash.slice(1).split(/\?(.*)/s);
  if (path === '/') return { name: 'home', params: new URLSearchParams(query) };

  const match = /^\/projects\/([^/]+)\/?$/.exec(path);
  const id = match ? decode(match[1]) : null;
  return id ? { name: 'project', id } : { name: 'not-found' };
}

export function projectHref(id: string): string {
  return `#/projects/${encodeURIComponent(id)}`;
}

export function homeHref(params?: URLSearchParams): string {
  const query = params?.toString();
  return query ? `#/?${query}` : '#/';
}

/** Calls onRoute now and after every route change. */
export function startRouter(onRoute: (route: Route) => void): void {
  onRoute(parseHash(location.hash) ?? { name: 'home', params: new URLSearchParams() });
  addEventListener('hashchange', () => {
    const route = parseHash(location.hash);
    if (route) onRoute(route);
  });
}

function decode(part: string): string | null {
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
}
