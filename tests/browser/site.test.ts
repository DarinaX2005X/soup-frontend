// The site in a real browser (Chromium through Playwright, served by Vite), with site.json
// replaced by data made for each case:
//   1. addresses changing fast and quick theme switches never take the tab down, and the
//      page always ends on the right screen;
//   2. a parent that is not in the list is shown as text, not as a link;
//   3. a status other than the four of the brief is shown exactly as given;
//   4. a picture on another host is shown as a link (never loaded), a date that cannot be
//      read is shown as it is;
//   5. going home → project → home, by the address and by the back button, draws home without
//      an error and the strip above the list still names the group scrolled to;
//   6. a screen lets go of what it started once the next one replaces it: no listeners on the
//      window or document pile up with visits to home, no observer keeps watching removed
//      elements, also when the address changes while the first list is still being built;
//   7. site.json that comes on "Try again" draws the site as a normal load does, with nothing
//      of the error screen left behind;
//   8. back on the list (the back button, "All projects"), the page is where it was left and
//      the card just left is in view: the cards are laid out before the page is scrolled;
//   9. Escape closes the filters panel when focus is not in it (Safari does not focus a
//      button it clicks);
//  10. in WebKit, theme changes with the address changing while they grow, then resizes,
//      never take the tab down (a theme change ended early under a new screen did, in about
//      one tab in three, so the test runs eight);
//  11. on a phone, the waves of the pixel field stay on the bottom edge of the first screen
//      while the page scrolls and the window height changes as the address bar hides and
//      comes back (drawn only at the field's slow pace, they trailed behind and snapped back).
// Any uncaught error on any page fails the test it happened in. Chromium reports an unhandled
// promise rejection the same way (Playwright's "pageerror"), so a failed render that nobody
// awaits fails too.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { chromium, webkit, type Browser, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { installProbe } from '../../scripts/sweep-probe.mjs';

let server: ViteDevServer;
let browser: Browser;
let base = '';
// Every uncaught error and unhandled rejection of every page of the current test.
let pageErrors: string[] = [];
// The 40-project set of the gate (scripts/gen-sets.mjs), loaded in beforeAll.
let fleet: SiteData;

type SiteData = { schema?: number; company: object; projects: Array<{ id: string; name?: string }> };
/** What the probe (scripts/sweep-probe.mjs) counts on the page. */
type Leaks = { listeners: Record<string, number>; detached: Record<string, number> };

const project = (id: string, fields: Record<string, unknown> = {}) => ({ id, name: `Project ${id}`, summary: `What ${id} does.`, status: 'beta', ...fields });
const many = Array.from({ length: 24 }, (_, i) => project(`p-${i}`, { status: ['released', 'beta', 'in_development', 'archived'][i % 4] }));

const DATA: SiteData = {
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
  const { generateSets } = await import(new URL('../../scripts/gen-sets.mjs', import.meta.url).href);
  fleet = generateSets().find((set: { name: string }) => set.name === 'gen-fleet').data;
}, 60_000);

afterEach(() => {
  const errors = pageErrors;
  pageErrors = [];
  expect(errors, 'uncaught errors or unhandled rejections on the page').toEqual([]);
});

afterAll(async () => {
  await browser?.close();
  await server?.close();
});

async function open(
  width = 1440,
  data: SiteData | (() => SiteData | null) = DATA,
): Promise<{ page: Page; outside: string[]; errors: string[] }> {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'no-preference' });
  await context.addInitScript(installProbe, null);
  const outside: string[] = [];
  const errors: string[] = [];
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/site.json')) {
      const json = typeof data === 'function' ? data() : data;
      return json ? route.fulfill({ json }) : route.fulfill({ status: 404, body: 'Not found' });
    }
    if (url.hostname !== '127.0.0.1') {
      outside.push(url.href);
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => {
    errors.push(error.message);
    pageErrors.push(error.message);
  });
  return { page, outside, errors };
}

async function showProject(page: Page, id: string): Promise<void> {
  await page.goto(`${base}#/projects/${id}`);
  await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
}

/** Changes the address the way a link does, without a new page load. */
async function setHash(page: Page, hash: string): Promise<void> {
  await page.evaluate((to) => (location.hash = to), hash);
}

const leaks = (page: Page): Promise<Leaks> => page.evaluate(() => (window as unknown as { __sweepLeaks(): Leaks }).__sweepLeaks());

async function homeDrawn(page: Page, count: number): Promise<void> {
  await page.waitForFunction((n) => document.querySelector('#app > main.home') !== null && document.querySelectorAll('.home-results .home-card').length >= n, count);
}

/**
 * Scrolls into a group, past its head when it is tall enough (so the search above the list is
 * out of view), and checks that the strip shows that group.
 */
async function expectStripShows(page: Page, index: number): Promise<void> {
  const title = await page.evaluate((i) => {
    const group = document.querySelectorAll<HTMLElement>('.home-results > .home-group')[i];
    const box = group.getBoundingClientRect();
    const into = Math.max(0, Math.min(400, box.height - innerHeight / 2));
    window.scrollTo({ top: box.top + scrollY - 100 + into, behavior: 'instant' });
    return group.querySelector('.home-group__title')?.textContent ?? '';
  }, index);
  expect(title).not.toBe('');
  await expect
    .poll(() =>
      page.evaluate(() => ({
        shown: document.querySelector('.home-bar')?.classList.contains('is-shown') ?? false,
        hidden: document.querySelector<HTMLElement>('.home-bar__group')?.hidden ?? true,
        name: document.querySelector('.home-bar__name')?.textContent ?? '',
      })),
    )
    .toEqual({ shown: true, hidden: false, name: title });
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

  it('5. goes home → project → home and back again without an error, with the group strip working', async () => {
    for (const [name, data] of [['test', DATA], ['gen-fleet', fleet]] as const) {
      const { page, errors } = await open(390, data);
      const cards = data.projects.length;
      const ids = data.projects.map((p) => encodeURIComponent(p.id));
      await page.goto(base);
      await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
      await homeDrawn(page, cards);

      // Home by the address, as a link or `location.hash = '#/'` does.
      await setHash(page, `#/projects/${ids[0]}`);
      await page.waitForSelector('#app > main.pp');
      await setHash(page, '#/');
      await homeDrawn(page, cards);
      await expectStripShows(page, 1);
      await expectStripShows(page, 0);

      // Home by the back button.
      await setHash(page, `#/projects/${ids[1]}`);
      await page.waitForSelector('#app > main.pp');
      await page.goBack();
      await homeDrawn(page, cards);
      await expectStripShows(page, 0);
      await expectStripShows(page, 1);

      // Forward to the project and back once more.
      await page.goForward();
      await page.waitForSelector('#app > main.pp');
      await page.goBack();
      await homeDrawn(page, cards);
      await page.waitForTimeout(200);
      expect(errors, name).toEqual([]);
      await page.context().close();
    }
  }, 60_000);

  it('6. lets go of what a screen started once the next screen replaces it', async () => {
    const { page, errors } = await open(390, fleet);
    const cards = fleet.projects.length;
    // A project with an install command, whose block watches its own size.
    const id = encodeURIComponent(fleet.projects.find((p) => (p as { install?: string }).install)!.id);
    // The address changes while the first list is still being built, card by card.
    await page.goto(base);
    await setHash(page, `#/projects/${id}`);
    await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
    await page.waitForTimeout(500);
    expect((await leaks(page)).detached, 'observers left on the list left while it was built').toEqual({});

    // The footer stays on every screen: its name is woken once, before counting.
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(2000);
    // Home and back, long enough on home for its name to start its pixels, and left from the
    // list, scrolled down past the name (so the name is not running when its screen goes).
    const trips = async (n: number) => {
      for (let i = 0; i < n; i++) {
        await setHash(page, '#/');
        await homeDrawn(page, cards);
        await page.waitForTimeout(1500);
        await page.evaluate(() => window.scrollTo({ top: document.querySelector('.home-results')!.getBoundingClientRect().top + scrollY, behavior: 'instant' }));
        await page.waitForTimeout(400);
        await setHash(page, `#/projects/${id}`);
        await page.waitForSelector('#app > main.pp');
      }
      await page.waitForTimeout(300);
      return leaks(page);
    };
    const once = await trips(1);
    const more = await trips(3);
    expect(more.listeners, 'listeners on the window and document after 1 and after 4 visits to home').toEqual(once.listeners);
    expect(more.detached, 'observers still watching elements of screens that are gone').toEqual({});
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  it('7. draws the site when site.json comes on "Try again", as a normal load does', async () => {
    let served = false;
    const { page, errors } = await open(390, () => (served ? DATA : null));
    await page.goto(base);
    await page.waitForFunction(() => document.documentElement.dataset.state === 'error');
    served = true;
    await page.locator('#app .message .btn').click();
    await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
    await homeDrawn(page, DATA.projects.length);
    expect(await page.evaluate(() => [document.querySelectorAll('.site-header__theme').length, document.querySelectorAll('.site-footer').length, document.querySelectorAll('.site-footer--bare').length])).toEqual([1, 1, 0]);

    // The same visit on the retried page and on one that loaded at once leaves the same listeners.
    const visit = async (tab: Page) => {
      await setHash(tab, '#/projects/p-1');
      await tab.waitForSelector('#app > main.pp');
      await tab.goBack();
      await homeDrawn(tab, DATA.projects.length);
      await tab.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await tab.waitForTimeout(1500);
      await tab.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await tab.waitForTimeout(300);
      return leaks(tab);
    };
    const retried = await visit(page);
    const plain = await page.context().newPage();
    await plain.goto(base);
    await plain.waitForFunction(() => document.documentElement.dataset.state === 'ready');
    await plain.waitForTimeout(1500);
    const normal = await visit(plain);
    expect(retried.listeners).toEqual(normal.listeners);
    expect(retried.detached).toEqual({});
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  it('8. comes back to the list where it was left, by the back button and by "All projects"', async () => {
    const { page, errors } = await open(768, fleet);
    const cards = fleet.projects.length;
    await page.goto(base);
    await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
    await page.waitForTimeout(500);
    const last = page.locator('.home-results .card__link').last();
    const href = (await last.getAttribute('href'))!;
    await last.scrollIntoViewIfNeeded();
    const leftAt = await page.evaluate(() => Math.round(scrollY));
    expect(leftAt).toBeGreaterThan(2000);
    await last.click();
    await page.waitForSelector('#app > main.pp');
    await page.goBack();
    await homeDrawn(page, cards);
    await page.waitForTimeout(400);
    expect(Math.abs((await page.evaluate(() => Math.round(scrollY))) - leftAt), 'distance from where home was left').toBeLessThanOrEqual(2);

    await page.locator(`.home-results .card__link[href="${href}"]`).click();
    await page.waitForSelector('#app > main.pp');
    await page.locator('.pp-crumbs__home').click();
    await homeDrawn(page, cards);
    await page.waitForTimeout(400);
    const card = await page.evaluate((to) => {
      const link = document.querySelector(`.home-results .card__link[href="${to}"]`)!;
      const box = link.closest('.card')!.getBoundingClientRect();
      return { focused: document.activeElement === link, inView: box.top < innerHeight && box.bottom > 0 };
    }, href);
    expect(card).toEqual({ focused: true, inView: true });
    expect(errors).toEqual([]);
    await page.context().close();
  }, 60_000);

  it('9. closes the filters panel on Escape wherever focus is', async () => {
    const { page } = await open(1024, fleet);
    await page.goto(base);
    await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
    await page.locator('.home-more').click();
    await page.locator('#home-filters .chip').first().click();
    // Where Safari leaves focus after a click on a button.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('Escape');
    expect(await page.locator('#home-filters').isHidden()).toBe(true);
    expect(await page.locator('.home-more').getAttribute('aria-expanded')).toBe('false');
    await page.context().close();
  });

  it('10. survives theme changes during navigation, then resizes, in WebKit', async () => {
    const engine = await webkit.launch();
    try {
      let crashes = 0;
      for (let tab = 0; tab < 8; tab++) {
        const page = await engine.newPage({ viewport: { width: 768, height: 1000 } });
        await page.route('**/site.json', (route) => route.fulfill({ json: DATA }));
        let crashed = false;
        page.on('crash', () => (crashed = true));
        page.on('pageerror', (error) => pageErrors.push(error.message));
        await page.goto(base);
        await page.waitForFunction(() => document.documentElement.dataset.state === 'ready');
        try {
          for (let i = 0; i < 6; i++) {
            await page.locator('.site-header__theme > button').click();
            await page.locator('.menu__item').nth([1, 2, 0][i % 3]).click();
            await setHash(page, i % 2 ? '#/' : `#/projects/p-${i}`);
            await page.waitForTimeout(60 + i * 40);
          }
          await page.waitForTimeout(1200);
          for (let i = 0; i < 12 && !crashed; i++) {
            const width = [360, 1024, 1440, 768][i % 4];
            await page.setViewportSize({ width, height: 900 });
            await page.waitForTimeout(250);
          }
        } catch {
          // a crashed tab stops answering; counted below
        }
        if (crashed) crashes++;
        await page.close().catch(() => {});
      }
      expect(crashes, 'WebKit tabs that crashed').toBe(0);
    } finally {
      await engine.close();
    }
  }, 180_000);

  it('11. keeps the waves on the edge of the first screen while a phone scrolls and its address bar hides', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
      reducedMotion: 'no-preference',
    });
    await context.route('**/site.json', (route) => route.fulfill({ json: DATA }));
    const page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto(base);
    await page.waitForSelector('canvas.pixel-field.is-on');
    await page.waitForTimeout(800);
    // Each frame scrolls 8 px and then reads where the row of largest squares is, against the
    // bottom of the first screen, from the painted canvas.
    const run = (frames: number, dy: number) =>
      page.evaluate(
        async ({ frames, dy }) => {
          const hero = document.querySelector('.home-hero')!;
          const canvas = document.querySelector<HTMLCanvasElement>('canvas.pixel-field')!;
          const ctx = canvas.getContext('2d')!;
          const offsets: number[] = [];
          for (let i = 0; i < frames; i++) {
            scrollBy(0, dy);
            await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));
            const bottom = hero.getBoundingClientRect().bottom;
            const scale = canvas.width / parseFloat(canvas.style.width);
            const top = Math.max(0, Math.floor((bottom - 280) * scale));
            const end = Math.min(canvas.height, Math.ceil((bottom + 120) * scale));
            const data = ctx.getImageData(0, top, canvas.width, end - top).data;
            const rows: number[] = [];
            for (let y = 0; y < end - top; y += Math.round(scale)) {
              let sum = 0;
              for (let x = 0; x < canvas.width; x++) sum += data[(y * canvas.width + x) * 4 + 3];
              rows.push(sum);
            }
            let peak = 0;
            let best = -1;
            for (let r = 5; r < rows.length - 5; r++) {
              let sum = 0;
              for (let k = r - 5; k <= r + 5; k++) sum += rows[k];
              if (sum > best) (best = sum), (peak = r);
            }
            offsets.push(top / scale + peak - bottom);
          }
          return offsets;
        },
        { frames, dy },
      );
    const offsets = [...(await run(20, 8))];
    for (const [height, dy] of [[760, 8], [844, -8], [760, -8]] as const) {
      const [, more] = await Promise.all([page.setViewportSize({ width: 390, height }), run(20, dy)]);
      offsets.push(...more);
    }
    const mean = offsets.reduce((a, b) => a + b, 0) / offsets.length;
    const spread = Math.sqrt(offsets.reduce((a, b) => a + (b - mean) ** 2, 0) / offsets.length);
    // The waves themselves move a little; trailing the scroll moved them by tens of pixels.
    expect(spread, `offsets of the waves from the first screen's bottom: ${offsets.map(Math.round).join(' ')}`).toBeLessThan(13);
    await context.close();
  }, 60_000);
});
