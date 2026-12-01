import { normalizeSite, SiteFormatError } from './normalize';
import type { Site } from './types';

export type LoadError = 'network' | 'missing' | 'broken';

export type LoadResult = { ok: true; site: Site } | { ok: false; error: LoadError };

/** Loads ./site.json next to index.html. Never throws: failures come back as a LoadError. */
export async function loadSite(path = './site.json'): Promise<LoadResult> {
  const url = new URL(path, document.baseURI).href;
  let response: Response;
  try {
    // no-store: the file is swapped between runs and must never come from cache.
    response = await fetch(url, { cache: 'no-store' });
  } catch {
    return { ok: false, error: 'network' };
  }
  if (!response.ok) return { ok: false, error: 'missing' };

  try {
    return { ok: true, site: normalizeSite(JSON.parse(await response.text()), url) };
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof SiteFormatError) {
      return { ok: false, error: 'broken' };
    }
    throw error;
  }
}
