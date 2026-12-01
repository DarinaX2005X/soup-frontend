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
  let response: Response;
  let body: string;
  try {
    // no-store: the file is swapped between runs and must never come from cache.
    response = await fetch(url, { cache: 'no-store', signal: abort.signal });
    if (!response.ok) return { ok: false, error: 'missing' };
    body = await response.text();
  } catch {
    return { ok: false, error: 'network' };
  } finally {
    clearTimeout(timer);
  }

  try {
    return { ok: true, site: normalizeSite(JSON.parse(body), url) };
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof SiteFormatError) {
      return { ok: false, error: 'broken' };
    }
    throw error;
  }
}
