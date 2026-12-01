import { describe, expect, it } from 'vitest';
import { emailHref, safeHref } from '../../src/data/links';

describe('safeHref', () => {
  it('lets http, https and mailto through', () => {
    expect(safeHref('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(safeHref(' http://example.com ')).toBe('http://example.com/');
    expect(safeHref('mailto:team@example.com')).toBe('mailto:team@example.com');
  });

  it.each([
    "javascript:document.title='XSS'",
    'JaVaScRiPt:alert(1)',
    '  javascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    '//evil.example.com',
    'docs/page.html',
    '#/projects/x',
    '',
    'not a url',
  ])('refuses %j', (value) => {
    expect(safeHref(value)).toBeNull();
  });
});

describe('emailHref', () => {
  it('makes a mailto link only from something that looks like an address', () => {
    expect(emailHref('team@trysoup.dev')).toBe('mailto:team@trysoup.dev');
    expect(emailHref('team@x.dev?subject=hi')).toBe('mailto:team@x.dev?subject=hi');
    expect(emailHref('<b>@x.y')).toBeNull();
    expect(emailHref('javascript:alert(1)//@x.y')).toBeNull();
    expect(emailHref('not an email')).toBeNull();
    expect(emailHref('')).toBeNull();
  });
});
