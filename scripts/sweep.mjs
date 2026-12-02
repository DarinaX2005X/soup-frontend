// The sweep: every path a visitor can take through the built site, in Chromium, Firefox and
// WebKit, at five widths and in both themes, on every data set the gate uses and on broken
// data. dist/ is served the way the judges serve it (scripts/serve.mjs: plain files, no
// rewrites), one folder per data set with its own site.json.
//
// A problem is anything a visitor could run into: an uncaught error or unhandled rejection,
// console.error or console.warn, a failed request, the page scrolling sideways, text cut off
// or overlapping, a control covered by something else, an empty box, a screen that does not
// end where its address says, a strip, filter, copy button or theme menu that does not do
// its job, and what a screen leaves behind when it is gone (listeners on the window and
// document piling up, observers still watching removed elements, animation loops that
// outlive their screen).
//
//   npm run sweep                         build, then the whole matrix
//   npm run sweep -- --no-build           the current dist/
//   npm run sweep -- --browsers chromium  --widths 360,1440  --themes light  --sets fleet
//   npm run sweep -- --jobs 4             pages open at once per browser (default 2)
//   npm run sweep -- --steps theme,resiz  only the steps whose names contain these words
//   npm run sweep -- --quick              Chromium, 360 and 1440, light: a fast first look
//   npm run sweep -- --no-build --dist <folder>   another build of the site
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';
import { inspectPage } from './gate-page.mjs';
import { generateSets } from './gen-sets.mjs';
import { startServer } from './serve.mjs';
import { coveredControls, installProbe } from './sweep-probe.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const quick = args.includes('--quick');
const BROWSERS = { chromium, firefox, webkit };
const browserNames = option('browsers', quick ? 'chromium' : 'chromium,firefox,webkit').split(',');
const WIDTHS = option('widths', quick ? '360,1440' : '360,768,1024,1440').split(',').map(Number);
const THEMES = option('themes', quick ? 'light' : 'light,dark').split(',');
const onlySets = option('sets', null)?.split(',') ?? null;
const JOBS = Number(option('jobs', 2));
// Only the steps whose names contain one of these words (the first load always runs).
const onlySteps = option('steps', null)?.split(',') ?? null;
const HEIGHT = (width) => (width < 600 ? 780 : width < 1100 ? 1000 : 900);
const BREAKPOINTS = [360, 768, 1024, 1440];

// ---------- the report ----------

const problems = new Map(); // key → { kind, set, step, message, where: Set }
function record(run, step, kind, message) {
  const text = String(message).split(/\r?\n/)[0].slice(0, 300);
  const key = [kind, run.set, step, text].join('\u0000');
  const item = problems.get(key) ?? { kind, set: run.set, step, message: text, where: new Set() };
  item.where.add(`${run.browser} ${run.width} ${run.theme}`);
  problems.set(key, item);
}

// ---------- data ----------

const text = (v) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '');
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? [v] : []);

function dataSets(root) {
  const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
  const sets = [
    { name: 'public', data: read('public/site.json') },
    { name: 'stress', data: read('tests/fixtures/site.stress.json') },
    ...generateSets(),
  ];
  return sets.filter((s) => !onlySets || onlySets.some((n) => s.name.includes(n)));
}

/**
 * Data the site cannot show, or has nothing in. `site` is what site.json holds (null: no file).
 * company.name is always there (brief, 2.1), so every readable variant has one.
 */
const BROKEN = [
  { name: 'missing site.json', site: null, error: true },
  { name: 'invalid site.json', site: '{"company": {"name": "Broken', error: true },
  { name: 'site.json is a list', site: '[]', error: true },
  { name: 'site.json is null', site: 'null', error: true },
  { name: 'site.json is a string', site: '"projects"', error: true },
  { name: 'only a company name', site: '{"company": {"name": "Nobody Yet"}, "projects": []}' },
  { name: 'empty projects', site: '{"schema": 1, "company": {"name": "Nobody Yet", "tagline": "Soon."}, "projects": null}' },
  { name: 'projects not a list', site: '{"company": {"name": "Odd"}, "projects": {"a": 1}}' },
  { name: 'odd projects', site: '{"company": {"name": "Odd", "about": ""}, "projects": [{"id": "x", "name": "X", "status": "beta"}, 5, null, "y", {"id": "x", "status": ""}]}' },
];

function dataImageUrls(data, base) {
  const urls = new Set();
  for (const p of list(data?.projects)) {
    try {
      if (isObject(p) && text(p.image)) urls.add(new URL(text(p.image), new URL('site.json', base)).href);
    } catch {
      // not an address
    }
  }
  return urls;
}

/** A folder with dist/ and this site.json, served on its own port. */
async function serveSite(dist, site) {
  const dir = mkdtempSync(join(tmpdir(), 'sweep-'));
  cpSync(dist, dir, { recursive: true });
  rmSync(join(dir, 'site.json'), { force: true });
  if (site !== null) writeFileSync(join(dir, 'site.json'), typeof site === 'string' ? site : JSON.stringify(site));
  const server = await startServer(dir);
  return { dir, url: server.url, close: async () => (await server.close(), rmSync(dir, { recursive: true, force: true })) };
}

// ---------- a page under watch ----------

async function openRun(browser, run, base, allowed) {
  const context = await browser.newContext({
    viewport: { width: run.width, height: HEIGHT(run.width) },
    reducedMotion: 'no-preference',
    ...(run.browser === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}),
  });
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    run.step && record(run, run.step, 'request outside', url.href);
    return route.abort();
  });
  const seen = new Set();
  const say = (kind, message) => {
    // Chromium reports an unhandled rejection both ways; one is enough.
    const key = `${String(message).replace(/^Uncaught (\(in promise\) )?/, '')}`;
    if (seen.has(key) && kind !== 'console') return;
    seen.add(key);
    record(run, run.step, kind, message);
  };
  await context.exposeBinding('__sweepReport', (_source, kind, message) => say(kind, message));
  await context.addInitScript(installProbe, run.theme);
  const watch = (page) => {
    page.on('pageerror', (error) => say('uncaught error', error.message));
    page.on('crash', () => record(run, run.step, 'crash', 'the tab crashed'));
    page.on('console', (msg) => {
      if (!['error', 'warning'].includes(msg.type())) return;
      const where = msg.location()?.url ?? '';
      if (allowed.has(where) || [...allowed].some((u) => msg.text().includes(u))) return;
      // Firefox logs a download the page itself dropped (a reload mid-load) as an error:
      // status 2152398850 is NS_BINDING_ABORTED, not a failed request.
      if (/status=2152398850/.test(msg.text())) return;
      record(run, run.step, `console.${msg.type() === 'warning' ? 'warn' : 'error'}`, msg.text());
    });
    page.on('response', (response) => {
      if (response.status() >= 400 && !allowed.has(response.url())) record(run, run.step, 'failed request', `${response.status()} ${response.url()}`);
    });
    page.on('requestfailed', (request) => {
      const url = request.url();
      const error = request.failure()?.errorText ?? '';
      // A request the page itself dropped on reload or on leaving is not a failure.
      if (allowed.has(url) || new URL(url).hostname !== '127.0.0.1' || /abort|cancel|NS_BINDING_ABORTED/i.test(error)) return;
      record(run, run.step, 'failed request', `${error} ${url}`);
    });
  };
  const page = await context.newPage();
  watch(page);
  return { context, page, newPage: async () => { const p = await context.newPage(); watch(p); return p; } };
}

const ready = (page, timeout = 15_000) => page.waitForFunction(() => document.documentElement.dataset.state, null, { timeout });
const setHash = (page, hash) => page.evaluate((to) => (location.hash = to), hash);
const pause = (page, ms) => page.waitForTimeout(ms);

/** Two frames and a moment: what the last action started has been laid out. */
async function settle(page, ms = 120) {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await pause(page, ms);
}

async function inspect(page, run, step, mode) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await settle(page, 60);
  const { fails } = await page.evaluate(inspectPage, { expect: [], forbid: [], mode });
  for (const f of fails) {
    // The first screen is the company's name, large; with no tagline, about or projects the
    // name is all there is to say, and the h1 is the content, not a heading over nothing.
    if (f.check === 'no empty boxes' && f.message.startsWith('<section.home-hero> has only a heading')) continue;
    record(run, step, f.check, f.message);
  }
  for (const c of await page.evaluate(coveredControls)) record(run, step, 'covered control', c);
}

/** The screen of a project by its name in the h1. */
async function onProject(page, name, timeout = 8000) {
  await page.waitForFunction(
    (want) => {
      const h1 = document.querySelector('#app > main.pp h1');
      return h1 && h1.textContent === want;
    },
    name,
    { timeout },
  );
}

async function onHome(page, cards, timeout = 8000) {
  await page.waitForFunction(
    (n) => document.querySelector('#app > main.home') && document.querySelectorAll('.home-results .home-card').length >= n,
    cards,
    { timeout },
  );
}

/** Every step runs on its own: a failure is recorded and the next step starts on a fresh load. */
async function step(run, name, body) {
  if (onlySteps && !name.startsWith('first load') && !onlySteps.some((word) => name.includes(word))) return;
  run.step = name;
  try {
    await body();
  } catch (error) {
    record(run, name, 'step failed', String(error.message ?? error).split(/\r?\n/)[0]);
    run.broken = true;
  }
}

/**
 * Where the strip over the list has to name the group scrolled into (narrower than 1200 px,
 * with search shown), it does; wider, the strip shows its way back to the search.
 */
async function checkStrip(page, run, how) {
  const tools = await page.evaluate(() => Boolean(document.querySelector('.home-tools')));
  if (!tools) return;
  const groups = await page.evaluate(() => document.querySelectorAll('.home-results > .home-group').length);
  for (let i = 0; i < Math.min(groups, 3); i++) {
    const { title, away } = await page.evaluate((index) => {
      const group = document.querySelectorAll('.home-results > .home-group')[index];
      const box = group.getBoundingClientRect();
      const to = box.top + scrollY - 100 + Math.max(0, Math.min(400, box.height - innerHeight / 2));
      window.scrollTo({ top: to, behavior: 'instant' });
      window.__sweepScroll = `${Math.round(to)} (now ${Math.round(scrollY)}, page ${document.documentElement.scrollHeight})`;
      // A short list cannot always scroll the search out of view; then there is no strip.
      return { title: group.querySelector('.home-group__title')?.textContent ?? '', away: document.querySelector('.home-tools').getBoundingClientRect().bottom < 0 };
    }, i);
    const ok = await page
      .waitForFunction(
        ({ name, wide, away }) => {
          const bar = document.querySelector('.home-bar');
          if (!away) return !bar?.classList.contains('is-shown');
          if (!bar?.classList.contains('is-shown')) return false;
          if (wide) return true;
          return !bar.querySelector('.home-bar__group')?.hidden && bar.querySelector('.home-bar__name')?.textContent === name;
        },
        { name: title, wide: run.width >= 1200, away },
        { timeout: 4000 },
      )
      .then(() => true, () => false);
    if (!ok) {
      const state = await page.evaluate(() => {
        const bar = document.querySelector('.home-bar');
        const groups = [...document.querySelectorAll('.home-results > .home-group')].map((g) => {
          const r = g.getBoundingClientRect();
          return `${Math.round(r.top)}..${Math.round(r.bottom)}`;
        });
        return `shown=${bar?.classList.contains('is-shown')} group hidden=${bar?.querySelector('.home-bar__group')?.hidden} name="${bar?.querySelector('.home-bar__name')?.textContent}" (groups at ${groups.join(', ')} in ${innerHeight}; scrolled to ${window.__sweepScroll}, at ${Math.round(scrollY)} of ${document.documentElement.scrollHeight})`;
      });
      record(run, run.step, 'list strip', `after ${how}, scrolled into group ${i + 1} ("${title}") the strip is wrong: ${state}`);
      break;
    }
  }
  // Back at the top the strip goes away.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  const gone = await page
    .waitForFunction(() => !document.querySelector('.home-bar')?.classList.contains('is-shown'), null, { timeout: 3000 })
    .then(() => true, () => false);
  if (!gone) record(run, run.step, 'list strip', `after ${how}, the strip stays at the top of the list`);
}

/** The cards home shows: the site's own view of the projects (ids after normalising). */
function homeProjects(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('.home-results .home-card .card__link')].map((a) => ({ href: a.getAttribute('href'), name: a.textContent })),
  );
}

// ---------- the paths ----------

async function runSet(browser, run, base, data) {
  const allowed = dataImageUrls(data, base);
  const { context, page, newPage } = await openRun(browser, run, base, allowed);
  const expected = list(data.projects).filter(isObject).length;
  let projects = [];
  let cards = 0;
  const fresh = async (hash = '#/') => {
    await page.goto('about:blank');
    await page.goto(base + hash);
    await ready(page);
    run.broken = false;
  };
  const backHome = async () => {
    await setHash(page, '#/');
    await onHome(page, cards);
  };

  await step(run, 'first load of #/', async () => {
    await page.goto(base + '#/');
    await ready(page);
    await page.evaluate(() => document.fonts.ready);
    await settle(page, 300);
    projects = await homeProjects(page);
    cards = projects.length;
    if (cards !== expected) record(run, run.step, 'home', `home shows ${cards} cards for ${expected} projects`);
    await inspect(page, run, run.step, 'home');
    await checkStrip(page, run, 'the first load');
  });

  await step(run, 'filters and search', async () => {
    if (run.broken) await fresh();
    if (!(await page.evaluate(() => Boolean(document.querySelector('.home-tools'))))) return;
    const shown = () => page.evaluate(() => document.querySelectorAll('.home-results .home-card').length);
    const countOf = (chip) => chip.evaluate((el) => Number(el.querySelector('.chip__count')?.textContent ?? NaN));
    // Every readiness chip shows as many cards as it counts; pressed again, it lets go.
    const chips = page.locator('.home-tools__row .chip');
    const n = await chips.count();
    for (let i = 0; i < n; i++) {
      const chip = chips.nth(i);
      await chip.click();
      await settle(page, 40);
      const want = await countOf(chip);
      const got = await shown();
      if (got !== want) record(run, run.step, 'filter', `readiness chip ${i + 1} counts ${want} but shows ${got} cards`);
      if (i === 1) await inspect(page, run, `${run.step}: one readiness chosen`, 'home');
      if (i > 0) {
        await chip.click();
        await settle(page, 40);
        if ((await shown()) !== cards) record(run, run.step, 'filter', `readiness chip ${i + 1} pressed again does not bring every card back`);
      }
    }
    // The panel with category and tag, every chip in it.
    const more = page.locator('.home-more');
    if (await more.count()) {
      await more.click();
      await settle(page);
      if (await page.locator('#home-filters').isHidden()) record(run, run.step, 'filter', 'the Filters button does not open the panel');
      await inspect(page, run, `${run.step}: filters panel open`, 'home');
      const facetChips = page.locator('#home-filters .chip');
      const m = await facetChips.count();
      for (let i = 0; i < m; i++) {
        const chip = facetChips.nth(i);
        await chip.click();
        await settle(page, 20);
        const want = await countOf(chip);
        const got = await shown();
        if (got !== want) record(run, run.step, 'filter', `panel chip ${i + 1} ("${await chip.innerText()}") counts ${want} but shows ${got} cards`);
        await chip.click();
        await settle(page, 20);
      }
      // On a phone the panel ends with the way to its results.
      const showResults = page.locator('.home-panel__show');
      if (await showResults.isVisible()) {
        await facetChips.first().click();
        await showResults.click();
        await settle(page, 400);
        if (!(await page.locator('#home-filters').isHidden())) record(run, run.step, 'filter', '"Show projects" does not close the panel');
        await page.locator('.home-clear').click();
        await settle(page);
      } else {
        await page.keyboard.press('Escape');
        await settle(page);
        if (!(await page.locator('#home-filters').isHidden())) record(run, run.step, 'filter', 'Escape does not close the filters panel');
      }
    }
    // Search: something found, nothing found, cleared by its button and by "Clear filters".
    const search = page.locator('#home-search');
    const word = projects[0]?.name.split(/\s+/).find((w) => /^[\p{L}\p{N}]{3,}$/u.test(w)) ?? projects[0]?.name ?? 'a';
    await search.fill(word);
    await settle(page, 60);
    if ((await shown()) === 0) record(run, run.step, 'search', `searching "${word}" (from a project name) finds nothing`);
    await inspect(page, run, `${run.step}: search with results`, 'home');
    await search.fill('zzqxjvv');
    await settle(page, 60);
    if (!(await page.locator('.home-empty').isVisible())) record(run, run.step, 'search', 'a search that finds nothing does not say so');
    await inspect(page, run, `${run.step}: search finds nothing`, 'home');
    await page.locator('.home-empty .btn').click();
    await settle(page, 60);
    if ((await shown()) !== cards || (await search.inputValue()) !== '') record(run, run.step, 'search', '"Clear filters" in the empty list does not bring every card back');
    await search.fill(word);
    await settle(page, 40);
    await page.locator('button[aria-label="Clear search"]').click();
    await settle(page, 40);
    if ((await shown()) !== cards) record(run, run.step, 'search', 'the clear button of the search does not bring every card back');
    // Filters in the address survive a reload.
    await search.fill(word);
    if (n > 1) await chips.nth(1).click();
    await settle(page, 40);
    const before = await page.evaluate(() => location.hash);
    await page.reload();
    await ready(page);
    await settle(page, 200);
    const after = await page.evaluate(() => ({ hash: location.hash, value: document.querySelector('#home-search')?.value }));
    if (after.hash !== before || after.value !== word) record(run, run.step, 'filter', `a reload loses the filters (${before} → ${after.hash}, search "${after.value}")`);
    await page.locator('.home-clear').click();
    await settle(page, 40);
  });

  await step(run, 'every project page', async () => {
    if (run.broken) await fresh();
    for (const p of projects) {
      run.step = `project ${p.href}`;
      await setHash(page, p.href);
      await onProject(page, p.name);
      await inspect(page, run, `project page`, 'project');
    }
  });

  await step(run, 'deep links', async () => {
    // A first load straight onto a project: the first, the last and one with an install command.
    const picks = [projects[0], projects.at(-1)].filter(Boolean);
    for (const p of picks) {
      await page.goto('about:blank');
      await page.goto(base + p.href);
      await ready(page);
      await onProject(page, p.name);
      await inspect(page, run, `deep link to a project`, 'project');
    }
    run.broken = false;
  });

  await step(run, 'install block: copy and keyboard scroll', async () => {
    const withInstall = list(data.projects).filter((p) => isObject(p) && text(p.install));
    for (const raw of withInstall.slice(0, 3)) {
      const p = projects.find((x) => x.name === (text(raw.name) || text(raw.id)));
      if (!p) continue;
      await page.goto('about:blank');
      await page.goto(base + p.href);
      await ready(page);
      await onProject(page, p.name);
      const button = page.locator('.install .btn');
      await button.click();
      await settle(page, 80);
      const label = await page.locator('.install__label').textContent();
      if (!['Copied', 'Press Ctrl+C'].includes(label)) record(run, run.step, 'copy', `the copy button says "${label}" after a press`);
      // The command scrolls inside its block with the keyboard, and fades at the edge with more.
      const code = page.locator('.install__cmd');
      const over = await code.evaluate((el) => el.scrollWidth - el.clientWidth);
      if (over > 2) {
        if (!(await code.evaluate((el) => el.classList.contains('has-more-end')))) record(run, run.step, 'install', 'a long command has no fade at the end');
        await code.focus();
        await page.keyboard.press('End');
        for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
        // Firefox scrolls by the keyboard smoothly: wait for it to arrive.
        const scrolled = async () =>
          page.waitForFunction((el) => el.scrollLeft > 0 && el.classList.contains('has-more-start'), await code.elementHandle(), { timeout: 3000 }).then(() => true, () => false);
        if (!(await scrolled())) {
          // Once more, in case the first keys came before focus did.
          await code.focus();
          for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
          await scrolled();
        }
        const moved = await code.evaluate((el) => ({ left: el.scrollLeft, start: el.classList.contains('has-more-start') }));
        if (moved.left < 1) record(run, run.step, 'install', 'the keyboard does not scroll a long command');
        else if (!moved.start) record(run, run.step, 'install', 'a scrolled command has no fade at the start');
      }
      // The button goes back to "Copy" after 1.6 s.
      await page.waitForFunction(() => document.querySelector('.install__label')?.textContent === 'Copy', null, { timeout: 4000 }).catch(() => {});
      if ((await page.locator('.install__label').textContent()) !== 'Copy') record(run, run.step, 'copy', 'the copy button does not go back to "Copy"');
    }
    if (withInstall.length) run.broken = true; // the next step starts on home
  });

  await step(run, 'home → project → home, every way', async () => {
    await fresh();
    await settle(page, 200);
    if (!projects.length) return;
    const first = projects[0];
    const last = projects.at(-1);
    const toProject = async (p, how) => {
      if (how === 'click') {
        await page.locator(`.home-results .card__link[href="${p.href}"]`).first().click();
      } else await setHash(page, p.href);
      await onProject(page, p.name);
      await settle(page);
    };
    // By the "All projects" link: home comes back at the card just left, in view and focused,
    // for a card at the top of the list and one far down it.
    for (const p of [first, last]) {
      await toProject(p, 'click');
      await page.locator('.pp-crumbs__home').click();
      await onHome(page, cards);
      await settle(page, 400);
      const card = await page.evaluate((href) => {
        const link = document.querySelector(`.home-results .card__link[href="${CSS.escape(href)}"]`);
        const box = link?.closest('.card')?.getBoundingClientRect();
        return { focused: document.activeElement === link, top: Math.round(box?.top ?? NaN), bottom: Math.round(box?.bottom ?? NaN), height: innerHeight };
      }, p.href);
      if (!card.focused) record(run, run.step, 'return', 'back by "All projects", focus is not on the card just left');
      if (!(card.top < card.height && card.bottom > 0)) record(run, run.step, 'return', `back by "All projects", the card just left is out of view (${card.top}..${card.bottom} in ${card.height})`);
      await checkStrip(page, run, 'going back by "All projects"');
    }
    // By the tile at the end of the page.
    await toProject(last, 'address');
    await page.locator('.pp-end__back').click();
    await onHome(page, cards);
    await checkStrip(page, run, 'going back by the tile at the end of a project');
    // By the header: the company name and "Projects".
    await toProject(first, 'address');
    await page.locator('.site-brand').click();
    await onHome(page, cards);
    await checkStrip(page, run, 'going home by the company name');
    await toProject(last, 'address');
    if (await page.locator('.site-nav__projects').count()) {
      await page.locator('.site-nav__projects').click();
      await onHome(page, cards);
      await checkStrip(page, run, 'going home by "Projects" in the header');
    }
    // By the address.
    await toProject(first, 'address');
    await backHome();
    await checkStrip(page, run, 'going home by the address');
    // By Back and Forward: home comes back where it was left.
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.locator(`.home-results .card__link[href="${last.href}"]`).first().scrollIntoViewIfNeeded();
    // What the visitor sees: where the card just opened stands on the screen.
    const cardTop = () =>
      page.evaluate((href) => Math.round(document.querySelector(`.home-results .card__link[href="${CSS.escape(href)}"]`).closest('.card').getBoundingClientRect().top), last.href);
    await settle(page, 200);
    const leftAt = await cardTop();
    await toProject(last, 'click');
    await page.goBack();
    await onHome(page, cards);
    await settle(page, 400);
    const backAt = await cardTop();
    // A few pixels are rounding of the layout (fonts, the name's size); a lost place is hundreds.
    if (Math.abs(backAt - leftAt) > 8) record(run, run.step, 'return', `back to home, the card just opened is at ${backAt} px on the screen, it was at ${leftAt} px`);
    await checkStrip(page, run, 'going back');
    await page.goForward();
    await onProject(page, last.name);
    await page.goBack();
    await onHome(page, cards);
    await checkStrip(page, run, 'back, forward and back again');
    await inspect(page, run, `${run.step}: home after the round trips`, 'home');
    // From project to project by the "Next project" card, and back twice.
    if (projects.length > 1) {
      await toProject(first, 'click');
      await page.locator('.pp-end__next .card__link').click();
      await page.waitForFunction((href) => location.hash !== href, first.href);
      await page.waitForSelector('#app > main.pp');
      await page.goBack();
      await onProject(page, first.name);
      await page.goBack();
      await onHome(page, cards);
      await checkStrip(page, run, 'two steps back from the next project');
    }
  });

  await step(run, 'fast navigation', async () => {
    if (run.broken) await fresh();
    const hashes = ['#/', ...projects.slice(0, 12).map((p) => p.href)];
    for (let i = 0; i < 30; i++) {
      await setHash(page, hashes[(i * 7) % hashes.length]);
      await pause(page, 20 + ((i * 53) % 130));
      if (i % 8 === 5) await page.goBack().catch(() => {});
    }
    const last = projects[projects.length > 2 ? 2 : 0];
    if (last) {
      await setHash(page, last.href);
      await onProject(page, last.name);
    }
    await backHome();
    await settle(page, 300);
    await checkStrip(page, run, 'fast navigation');
  });

  await step(run, 'theme menu', async () => {
    if (run.broken) await fresh();
    const choose = async (index) => {
      await page.locator('.site-header__theme > button').click();
      await page.locator('.menu__item').nth(index).click();
    };
    const values = ['system', 'light', 'dark'];
    // A change takes up to 760 ms; on a busy machine the capture before it can take longer.
    const changed = () => page.waitForFunction(() => !document.documentElement.dataset.transition, null, { timeout: 4000 }).catch(() => {});
    for (const index of [1, 2, 0, 2, 1]) {
      await choose(index);
      await pause(page, 300);
      await changed();
      await settle(page, 60);
      const state = await page.evaluate(() => ({
        theme: document.documentElement.dataset.theme ?? 'system',
        checked: document.querySelector('.menu__item[aria-checked="true"]')?.dataset.value,
        busy: document.documentElement.dataset.transition ?? null,
        animations: document.documentElement.getAnimations().length,
      }));
      if (state.theme !== values[index] || state.checked !== values[index]) record(run, run.step, 'theme', `chose ${values[index]}, the page has ${state.theme}, the menu checks ${state.checked}`);
      if (state.busy || state.animations) record(run, run.step, 'theme', `a theme change left ${state.busy ?? ''} ${state.animations} animations behind`);
    }
    // During navigation: a choice, and the address changes while it grows.
    for (let i = 0; i < 6 && projects.length; i++) {
      await choose([1, 2, 0][i % 3]);
      await setHash(page, i % 2 ? '#/' : projects[i % projects.length].href);
      await pause(page, 60 + i * 40);
    }
    await pause(page, 1000);
    await changed();
    await settle(page, 60);
    const left = await page.evaluate(() => [document.documentElement.dataset.transition ?? null, document.documentElement.getAnimations().length]);
    if (left[0] || left[1]) record(run, run.step, 'theme', `theme changes during navigation left ${left.join(' ')} behind`);
    // The keyboard: the down arrow opens it on the chosen item, Escape closes it on the button.
    await page.locator('.site-header__theme > button').focus();
    await page.keyboard.press('ArrowDown');
    const opened = await page.evaluate(() => !document.querySelector('#theme-menu').hidden && document.activeElement?.getAttribute('aria-checked') === 'true');
    await page.keyboard.press('Escape');
    const closed = await page.evaluate(() => document.querySelector('#theme-menu').hidden && document.activeElement === document.querySelector('.site-header__theme > button'));
    if (!opened || !closed) record(run, run.step, 'theme', 'the theme menu does not open and close with the keyboard');
    // Back to the theme of this run.
    await choose(values.indexOf(run.theme));
    await pause(page, 900);
  });

  await step(run, 'resizing on home and on a project', async () => {
    if (run.broken) await fresh();
    const screens = [['home', '#/'], projects[0] && ['project', projects[0].href]].filter(Boolean);
    for (const [label, hash] of screens) {
      await setHash(page, hash);
      if (label === 'home') await onHome(page, cards);
      else await onProject(page, projects[0].name);
      for (const width of [...BREAKPOINTS.filter((w) => w !== run.width), run.width]) {
        await page.setViewportSize({ width, height: HEIGHT(width) });
        await pause(page, 350);
        await inspect(page, run, `resized on ${label} to ${width}`, label === 'home' ? 'home' : 'project');
      }
      if (label === 'home') await checkStrip(page, run, 'resizing');
    }
  });

  await step(run, 'reload in the middle', async () => {
    if (run.broken) await fresh();
    if (projects[0]) {
      await setHash(page, projects[0].href);
      await onProject(page, projects[0].name);
      await page.reload();
      await ready(page);
      await onProject(page, projects[0].name);
    }
    // A reload while home still builds its list, and one more right after.
    await page.goto(base + '#/');
    await pause(page, 30);
    await page.reload();
    await pause(page, 80);
    await page.reload();
    await ready(page);
    await onHome(page, cards);
    await settle(page, 300);
    await checkStrip(page, run, 'reloads');
  });

  await step(run, 'addresses that lead nowhere', async () => {
    for (const [hash, title] of [
      ['#/nowhere', 'This page does not exist'],
      ['#/projects/no-such-project-id', 'There is no project at this address'],
      ['#/projects/%E0%A4%A', 'This page does not exist'],
      ['#/projects/', 'This page does not exist'],
    ]) {
      await setHash(page, hash);
      await page.waitForFunction((want) => document.querySelector('#app h1')?.textContent === want, title, { timeout: 5000 });
      await inspect(page, run, `address ${hash}`, 'project');
    }
    await page.goto('about:blank');
    await page.goto(base + '#/projects/no-such-project-id');
    await ready(page);
    await inspect(page, run, 'first load of an unknown project', 'project');
    await page.locator('#app .message a.btn').click();
    await onHome(page, cards);
  });

  await step(run, 'what screens leave behind', async () => {
    if (!projects.length) return;
    const p = projects[0];
    const probe = await newPage();
    await probe.goto(base + p.href);
    await ready(probe);
    await onProject(probe, p.name);
    // The footer is on every screen: its name is woken once, before counting.
    await probe.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await pause(probe, 2000);
    await probe.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pause(probe, 1000);
    await probe.evaluate(() => window.__sweepFrames());
    await pause(probe, 1500);
    const freshFrames = await probe.evaluate(() => window.__sweepFrames());
    const trip = async (times) => {
      for (let i = 0; i < times; i++) {
        await setHash(probe, '#/');
        await onHome(probe, cards);
        // Long enough for the first screen's name to start; then down to the list, past it.
        await settle(probe, 1200);
        await probe.evaluate(() => window.scrollTo({ top: document.querySelector('.home-results').getBoundingClientRect().top + scrollY, behavior: 'instant' }));
        await settle(probe, 300);
        if (i % 2) await probe.locator(`.home-results .card__link[href="${p.href}"]`).first().click();
        else await setHash(probe, p.href);
        await onProject(probe, p.name);
        await settle(probe, 150);
      }
      await pause(probe, 700);
      return probe.evaluate(() => window.__sweepLeaks());
    };
    const once = await trip(1);
    const more = await trip(4);
    for (const [key, count] of Object.entries(more.listeners)) {
      if (count > (once.listeners[key] ?? 0)) record(run, run.step, 'leak', `${key} listeners grow with every visit to home: ${once.listeners[key] ?? 0} → ${count}`);
    }
    for (const [key, count] of Object.entries(more.detached)) record(run, run.step, 'leak', `${count} × ${key} still watched after its screen is gone`);
    await probe.evaluate(() => window.__sweepFrames());
    await pause(probe, 1500);
    const afterFrames = await probe.evaluate(() => window.__sweepFrames());
    for (const site of Object.keys(afterFrames)) {
      if (!(site in freshFrames)) record(run, run.step, 'leak', `an animation loop keeps running after home is gone: ${site}`);
    }
    await probe.close();
  });

  await context.close();
}

/** Data that cannot be shown: the error screen and its "Try again", or an empty site. */
async function runBroken(browser, run, base, variant) {
  const allowed = new Set([`${base}site.json`]);
  const { context, page } = await openRun(browser, run, base, allowed);
  await step(run, 'first load', async () => {
    await page.goto(base + '#/');
    await ready(page);
    await settle(page, 300);
    const state = await page.evaluate(() => document.documentElement.dataset.state);
    if (variant.error && state !== 'error') record(run, run.step, 'error screen', `the page did not say the data could not be read (state ${state})`);
    await inspect(page, run, run.step, 'project');
    if (variant.error) {
      await page.locator('#app .message .btn').click();
      await page.waitForFunction(() => document.querySelector('.message__status')?.textContent, null, { timeout: 8000 });
      await inspect(page, run, 'after "Try again" fails', 'project');
    }
  });
  if (!variant.error) {
    await step(run, 'an unknown project and back', async () => {
      await setHash(page, '#/projects/x-does-not-exist');
      await page.waitForFunction(() => document.querySelector('#app h1')?.textContent === 'There is no project at this address');
      await inspect(page, run, run.step, 'project');
      await page.locator('#app .message a.btn').click();
      await page.waitForSelector('#app > main.home');
      await inspect(page, run, 'home again', 'home');
    });
  }
  await context.close();
}

/**
 * The data comes on the second try: the error screen gives way to the site, which works as
 * after a normal load and leaves nothing of the error screen behind.
 */
async function runRetry(browser, run, dist, data) {
  const site = await serveSite(dist, null);
  const base = site.url;
  const allowed = new Set([`${base}site.json`, ...dataImageUrls(data, base)]);
  const { context, page, newPage } = await openRun(browser, run, base, allowed);
  await step(run, 'the data loads on "Try again"', async () => {
    await page.goto(base + '#/');
    await ready(page);
    writeFileSync(join(site.dir, 'site.json'), JSON.stringify(data));
    await page.locator('#app .message .btn').click();
    await page.waitForSelector('#app > main.home', { timeout: 8000 });
    await page.waitForFunction(() => document.documentElement.dataset.state === 'ready', null, { timeout: 8000 });
    await settle(page, 1500);
    const counts = await page.evaluate(() => ({
      headers: document.querySelectorAll('.site-header').length,
      switches: document.querySelectorAll('.site-header__theme').length,
      footers: document.querySelectorAll('.site-footer').length,
      grounds: document.querySelectorAll('.site-footer--bare').length,
      canvases: document.querySelectorAll('.site-backdrop canvas').length,
    }));
    if (counts.headers !== 1 || counts.switches !== 1 || counts.footers !== 1 || counts.grounds !== 0 || counts.canvases !== 1) {
      record(run, run.step, 'retry', `after the retry the page has ${JSON.stringify(counts)}`);
    }
    await inspect(page, run, run.step, 'home');
    const cards = await page.evaluate(() => document.querySelectorAll('.home-results .home-card').length);
    const p = (await homeProjects(page))[0];
    // The same visit on the retried page and on a page that loaded at once: to a project and
    // back, down the list to the footer and up again.
    const visit = async (tab) => {
      await tab.locator(`.home-results .card__link[href="${p.href}"]`).first().click();
      await onProject(tab, p.name);
      await tab.goBack();
      await onHome(tab, cards);
      await checkStrip(tab, run, 'a retry');
      await tab.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await settle(tab, 1500);
      await tab.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await settle(tab, 300);
      return tab.evaluate(() => window.__sweepLeaks());
    };
    const after = await visit(page);
    // What a normal first load of the same data leaves on the window and document.
    const plain = await newPage();
    await plain.goto(base + '#/');
    await ready(plain);
    await settle(plain, 1500);
    const normal = await visit(plain);
    for (const [key, count] of Object.entries(after.listeners)) {
      if (count > (normal.listeners[key] ?? 0)) record(run, run.step, 'leak', `${key}: ${count} listeners after a retry, ${normal.listeners[key] ?? 0} after a normal load`);
    }
    for (const [key, count] of Object.entries(after.detached)) record(run, run.step, 'leak', `${count} × ${key} still watched after the error screen is gone`);
  });
  await context.close();
  await site.close();
}

// ---------- main ----------

async function pool(tasks, jobs) {
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) await tasks[next++]();
  };
  await Promise.all(Array.from({ length: Math.min(jobs, tasks.length) }, worker));
}

async function main() {
  const root = process.cwd();
  if (!args.includes('--no-build')) {
    const build = spawnSync('npm', ['run', 'build'], { stdio: 'inherit', shell: true });
    if (build.status !== 0) process.exit(1);
  }
  const dist = option('dist', join(root, 'dist'));
  const started = Date.now();
  const sets = dataSets(root);
  const served = [];
  for (const set of sets) served.push({ set, site: await serveSite(dist, set.data) });
  const broken = [];
  if (!onlySets || onlySets.includes('broken')) for (const variant of BROKEN) broken.push({ variant, site: await serveSite(dist, variant.site) });
  const publicData = JSON.parse(readFileSync(join(root, 'public/site.json'), 'utf8'));

  const combos = [];
  for (const width of WIDTHS) for (const theme of THEMES) combos.push({ width, theme });
  let runs = 0;
  try {
    await Promise.all(
      browserNames.map(async (name) => {
        const browser = await BROWSERS[name].launch();
        const tasks = [];
        for (const { set, site } of served) {
          for (const { width, theme } of combos) {
            tasks.push(async () => {
              const run = { browser: name, width, theme, set: set.name, step: '' };
              await runSet(browser, run, site.url, set.data).catch((e) => record(run, 'run', 'run failed', e.message));
              runs++;
            });
          }
        }
        for (const { variant, site } of broken) {
          for (const { width, theme } of combos) {
            tasks.push(async () => {
              const run = { browser: name, width, theme, set: variant.name, step: '' };
              await runBroken(browser, run, site.url, variant).catch((e) => record(run, 'run', 'run failed', e.message));
              runs++;
            });
          }
        }
        if (!onlySets || onlySets.includes('broken')) {
          for (const { width, theme } of combos) {
            tasks.push(async () => {
              const run = { browser: name, width, theme, set: 'retry', step: '' };
              await runRetry(browser, run, dist, publicData).catch((e) => record(run, 'run', 'run failed', e.message));
              runs++;
            });
          }
        }
        await pool(tasks, JOBS);
        await browser.close();
      }),
    );
  } finally {
    for (const { site } of [...served, ...broken]) await site.close();
  }

  const items = [...problems.values()];
  for (const item of items) {
    console.log(`PROBLEM ${item.kind} · ${item.set} · ${item.step} · ${item.message}\n        in ${[...item.where].slice(0, 6).join(', ')}${item.where.size > 6 ? ` and ${item.where.size - 6} more` : ''}`);
  }
  const report = join(tmpdir(), 'sweep-report.json');
  writeFileSync(report, JSON.stringify(items.map((i) => ({ ...i, where: [...i.where] })), null, 2));
  console.log(
    `\n${items.length ? 'FAILED' : 'PASSED'}: ${items.length} problems in ${runs} runs (${browserNames.join(', ')} × widths ${WIDTHS.join(', ')} × ${THEMES.join(', ')} × ${sets.length} data sets${broken.length ? ` + ${broken.length} broken + retry` : ''}) in ${((Date.now() - started) / 60000).toFixed(1)} min. Report: ${report}`,
  );
  process.exit(items.length ? 1 : 0);
}

await main();
