const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/**
 * Returns a URL that is safe to put in href, or null.
 * Only absolute http, https and mailto addresses pass. The URL parser removes tabs and
 * newlines and lower-cases the scheme, so tricks like "java\tscript:" or "JAVASCRIPT:" fail here.
 */
export function safeHref(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  return SAFE_PROTOCOLS.has(url.protocol) ? url.href : null;
}

const EMAIL = /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]+$/;

export function emailHref(email: string): string | null {
  return EMAIL.test(email) ? safeHref(`mailto:${email}`) : null;
}
