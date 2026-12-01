import { normalizeSite, SiteFormatError } from './normalize';
import type { Site } from './types';

export type LoadError = 'network' | 'missing' | 'broken';

export type LoadResult = { ok: true; site: Site } | { ok: false; error: LoadError };

// A server that answers nothing for this long is treated as a dropped connection, so the
// page never stays on "Loading" with no way on.
const TIMEOUT_MS = 15000;

/** Loads ./site.json next to index.html. Never throws: failures come back as a LoadError. */
export async function loadSite(path = './site.json'): Promise<LoadResult> {
  const url = new URL(path, document.baseURI).href;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  // The answer and its body both have to come in time; the early request of index.html has no
  // signal of its own, so the time limit is a promise raced against each step. It is always
  // handled, so a limit reached after the race is over is not an unhandled rejection.
  const timeout = new Promise<never>((_, reject) => abort.signal.addEventListener('abort', () => reject(new Error('timeout')), { once: true }));
  timeout.catch(() => {});
  let body: string;
  try {
    // no-store: the file is swapped between runs and must never come from cache. The first load
    // takes the request index.html started early, if there is one and it asked for this file.
    const early = takeEarlyRequest(path);
    const response = await Promise.race([early ?? fetch(url, { cache: 'no-store', signal: abort.signal }), timeout]);
    if (!response.ok) return { ok: false, error: 'missing' };
    body = await Promise.race([response.text(), timeout]);
  } catch {
    return { ok: false, error: 'network' };
  } finally {
    clearTimeout(timer);
  }

  try {
    return { ok: true, site: normalizeSite(JSON.parse(body), url) };
  } catch (error) {
    // Data that is not JSON or not an object is "broken"; anything else is a fault of the site
    // itself, reported, and the visitor still gets the screen with a way to try again.
    if (!(error instanceof SyntaxError || error instanceof SiteFormatError)) reportError(error);
    return { ok: false, error: 'broken' };
  }
}

/** The request for ./site.json that index.html starts before the script loads; given out once. */
function takeEarlyRequest(path: string): Promise<Response> | null {
  const holder = window as unknown as { __siteRequest?: Promise<Response> };
  const early = holder.__siteRequest;
  delete holder.__siteRequest;
  return path === './site.json' && early instanceof Promise ? early : null;
}
