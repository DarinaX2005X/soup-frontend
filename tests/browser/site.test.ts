// The site in a real browser (Chromium through Playwright, served by Vite), with site.json
// replaced by data made for each case:
//   1. addresses changing fast and quick theme switches never take the tab down, and the
//      page always ends on the right screen;
//   2. a parent that is not in the list is shown as text, not as a link;
//   3. a status other than the four of the brief is shown exactly as given;
//   4. a picture on another host is shown as a link (never loaded), a date that cannot be
//      read is shown as it is.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';

let server: ViteDevServer;
let browser: Browser;
let base = '';

const project = (id: string, fields: Record<string, unknown> = {}) => ({ id, name: `Project ${id}`, summary: `What ${id} does.`, status: 'beta', ...fields });
const many = Array.from({ length: 24 }, (_, i) => project(`p-${i}`, { status: ['released', 'beta', 'in_development', 'archived'][i % 4] }));

const DATA = {
  schema: 1,
  company: { name: 'Test Works', tagline: 'Tools for tests.', about: 'We make tools. They are for tests.' },
  projects: [
    ...many,
    project('orphan', { parent: 'no-such-project' }),
    project('self', { parent: 'self' }),
    project('loud', { status: 'RELEASED' }),
    project('words', { status: 'In development' }),
    project('remote', { image: 'https://images.example.com/remote.png', updated: 'not a date' }),
    project('script', { image: 'javascript:alert(1)' }),
  ],
};

beforeAll(async () => {
  server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'silent' });
  await server.listen();
  const address = server.httpServer!.address();
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 5173}/`;
  browser = await chromium.launch();
}, 60_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
});

async function open(width = 1440): Promise<{ page: Page; outside: string[]; errors: string[] }> {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'no-preference' });
  const outside: string[] = [];
  const errors: string[] = [];
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/site.json')) return route.fulfill({ json: DATA });
    if (url.hostname !== '127.0.0.1') {
      outside.push(url.href);
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  return { page, outside, errors };
}

async function showProject(page: Page, id: string): Promise<void> {
  await page.goto(`${base}#/projects/${id}`);
  await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
}

describe('the site in a browser', () => {
  it('1. survives 48 address changes 50–400 ms apart and ends on the screen of the last one', async () => {
    for (const width of [360, 1440]) {
      const { page, errors } = await open(width);
      let crashed = false;
      page.on('crash', () => (crashed = true));
      await page.goto(base);
      await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
      const ids = [...many, ...many].map((p) => p.id);
      for (let i = 0; i < ids.length && !crashed; i++) {
        await page.goto(`${base}#/projects/${ids[i]}`);
        await page.waitForTimeout(50 + ((i * 89) % 351));
      }
      expect(crashed).toBe(false);
      await page.waitForTimeout(300);
      expect(await page.locator('#app h1').textContent()).toBe(`Project ${ids.at(-1)}`);
      // The screen is drawn by the route change itself: no view transition between screens.
      expect(await page.evaluate(() => document.documentElement.dataset.transition ?? null)).toBeNull();
      expect(errors).toEqual([]);
      await page.context().close();
    }
  }, 120_000);

  it('1. survives 30 theme switches, most of them pressed while the previous one still grows', async () => {
    const { page, errors } = await open(390);
    let crashed = false;
    page.on('crash', () => (crashed = true));
    await page.goto(base);
    await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
    for (let i = 0; i < 30 && !crashed; i++) {
      await page.locator('.site-header__theme > button').click();
      await page.locator('.menu__item').nth([1, 2, 0][i % 3]).click();
      await page.waitForTimeout(30 + ((i * 37) % 200));
      if (i % 7 === 3) await page.goto(`${base}#/projects/p-${i}`);
    }
    expect(crashed).toBe(false);
    await page.waitForTimeout(1200);
    // The last change has finished and left nothing behind on the page.
    expect(await page.evaluate(() => [document.documentElement.dataset.transition, document.documentElement.getAnimations().length])).toEqual([undefined, 0]);
    expect(errors).toEqual([]);
    await page.context().close();
  }, 120_000);

  it('2. shows a parent that is not in the list as plain text', async () => {
    const { page } = await open();
    for (const [id, parent] of [['orphan', 'no-such-project'], ['self', 'self']]) {
      await showProject(page, id);
      const related = page.locator('.pp-block--related');
      await expect.poll(() => related.innerText()).toMatch(new RegExp(`Part of\\s+${parent}`));
      expect(await related.locator(`a[href="#/projects/${parent}"]`).count()).toBe(0);
    }
    await page.context().close();
  });

  it('3. shows a status other than the four of the brief exactly as given', async () => {
    const { page } = await open();
    for (const [id, raw] of [['loud', 'RELEASED'], ['words', 'In development']]) {
      await showProject(page, id);
      expect(await page.locator('.pp-ready .status__label').textContent()).toBe(raw);
    }
    await page.goto(base);
    await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
    const labels = await page.locator('.home-results .status__label').allTextContents();
    expect(labels).toContain('RELEASED');
    expect(labels).toContain('In development');
    await page.context().close();
  });

  it('4. shows a picture on another host as a link it never loads, and a date it cannot read as text', async () => {
    const { page, outside } = await open();
    await showProject(page, 'remote');
    const link = page.locator('.pp-block--details a', { hasText: 'https://images.example.com/remote.png' });
    expect(await link.getAttribute('href')).toBe('https://images.example.com/remote.png');
    expect(await page.locator('.pp-ready__updated').textContent()).toContain('not a date');
    await showProject(page, 'script');
    expect(await page.locator('.pp-block--details').innerText()).toContain('javascript:alert(1)');
    expect(await page.locator('.pp-block--details a[href^="javascript"]').count()).toBe(0);
    expect(outside).toEqual([]);
    await page.context().close();
  });
});
