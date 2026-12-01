// Repeats the judges' automatic gate (brief, section 4.1) and the robustness checks (4.2)
// on the public data, the stress set and three generated sets, at the three judged widths.
//
//   npm run gate                 build, zip, check everything
//   npm run gate -- --set stress only sets whose name contains "stress"
//   npm run gate -- --no-build   reuse the current dist/
//   npm run gate -- --no-sweep   skip the sweep of every path at the end
//
// At the end it runs the sweep (scripts/sweep.mjs) in Chromium at the judged widths 360 and
// 1440: every path a visitor can take, on every set and on broken data. `npm run sweep` runs
// the same in Chromium, Firefox and WebKit, at 360, 768, 1024 and 1440, in both themes.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { generateSets } from './gen-sets.mjs';
import { inspectPage } from './gate-page.mjs';
import { startServer } from './serve.mjs';
import { zipFolder } from './zip.mjs';

const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
const MAX_DIST = 15 * 1024 * 1024;
const MAX_FIRST_LOAD = 1500 * 1024;
const KNOWN_STATUS_WORDS = {
  released: 'ready|released|available|stable|live|use today',
  beta: 'beta|pilot|preview|testing',
  in_development: 'development|progress|building|coming',
  archived: 'archived|retired|no longer',
};

const args = process.argv.slice(2);
const onlySet = args.includes('--set') ? args[args.indexOf('--set') + 1] : null;

// ---------- report ----------

const results = new Map(); // key → { level, check, set, page, widths, message }
function record(level, check, set, page, width, message) {
  const key = [level, check, set, page, message].join('\u0000');
  const item = results.get(key) ?? { level, check, set, page, widths: [], message };
  if (width && !item.widths.includes(width)) item.widths.push(width);
  results.set(key, item);
}

function printReport(info) {
  const items = [...results.values()];
  const gateFirst = (a, b) => Number(b.check.startsWith('gate')) - Number(a.check.startsWith('gate'));
  const fails = items.filter((i) => i.level === 'fail').sort(gateFirst);
  const warns = items.filter((i) => i.level === 'warn');
  const line = (i) =>
    `  ${i.level.toUpperCase()} ${i.check} · ${i.set} · ${i.page}${i.widths.length ? ' @' + i.widths.join(',') : ''} · ${i.message}`;
  const LIMIT = 40;
  for (const list of [fails, warns]) {
    list.slice(0, LIMIT).forEach((i) => console.log(line(i)));
    if (list.length > LIMIT) console.log(`  … and ${list.length - LIMIT} more`);
  }
  console.log('');
  for (const text of info) console.log(`  ${text}`);
  const gateFails = fails.filter((i) => i.check.startsWith('gate')).length;
  console.log(
    `\n${fails.length ? 'FAILED' : 'PASSED'}: ${gateFails} gate failures, ${fails.length - gateFails} robustness failures, ${warns.length} warnings`,
  );
  return fails.length === 0;
}

// ---------- what each page must show, read straight from the raw data ----------

const isText = (v) => (typeof v === 'string' && v.trim() !== '') || (typeof v === 'number' && Number.isFinite(v));
const str = (v) => (isText(v) ? String(v).trim() : '');
const list = (v) => (Array.isArray(v) ? v : []);
const paragraphs = (v) => str(v).split(/\r?\n[ \t]*\r?\n/).map((p) => p.trim()).filter(Boolean);

function linkExpectations(links, field) {
  return list(links)
    .filter((l) => l && typeof l === 'object')
    .map((l) => str(l.label) || str(l.url))
    .filter(Boolean)
    .map((value) => ({ field, value }));
}

function homeExpectations(data) {
  const company = data.company ?? {};
  return [
    { field: 'company name', value: str(company.name), check: 'gate #2' },
    ...list(data.projects).map((p) => ({ field: `project name (${p.id})`, value: str(p.name) || p.id, check: 'gate #2' })),
    { field: 'company tagline', value: str(company.tagline) },
    // The first thought of the about text is on the first screen and the rest in the footer,
    // so a paragraph can be split between them: every sentence has to be there.
    ...paragraphs(company.about)
      .flatMap((p) => p.split(/(?<=[.!?])\s+/))
      .map((value) => ({ field: 'company about', value })),
    { field: 'company email', value: str(company.contact?.email) },
    ...linkExpectations(company.links, 'company link'),
  ].filter((e) => e.value);
}

function projectExpectations(p, data, siteDir, baseUrl) {
  const byId = new Map(list(data.projects).map((x) => [x.id, x]));
  const out = [
    { field: 'name', value: str(p.name) || p.id, check: 'gate #3' },
    { field: 'summary', value: str(p.summary), check: 'gate #3' },
  ];
  for (const field of ['tagline', 'audience', 'status_note', 'category', 'license', 'install']) {
    out.push({ field, value: str(p[field]) });
  }
  out.push(...paragraphs(p.description).map((value) => ({ field: 'description', value })));
  out.push(...list(p.tags).filter(isText).map((value) => ({ field: 'tag', value: str(value) })));
  out.push(...linkExpectations(p.links, 'link'));
  for (const h of list(p.highlights)) out.push({ field: 'highlight value', value: str(h?.value) }, { field: 'highlight label', value: str(h?.label) });
  for (const f of list(p.features)) out.push({ field: 'feature title', value: str(f?.title) }, { field: 'feature text', value: str(f?.text) });

  // The four values of the brief get the site's words; any other value is shown as given.
  const status = str(p.status);
  out.push(Object.hasOwn(KNOWN_STATUS_WORDS, status) ? { field: `status ${status}`, pattern: KNOWN_STATUS_WORDS[status] } : { field: 'status', value: status });

  const updated = str(p.updated);
  if (updated) out.push({ field: 'updated', value: updated, selector: /^\d{4}-\d{2}-\d{2}$/.test(updated) ? `time[datetime="${updated}"]` : null });

  const parent = str(p.parent);
  if (parent && parent !== p.id && byId.has(parent)) out.push({ field: 'parent', value: str(byId.get(parent).name) || parent });
  else if (parent) out.push({ field: 'parent as given', value: parent });
  for (const child of list(data.projects).filter((c) => str(c.parent) === p.id && c.id !== p.id)) {
    out.push({ field: 'child', value: str(child.name) || child.id, level: 'warn' });
  }

  const image = imageExpectation(str(p.image), siteDir, baseUrl);
  if (image) out.push(image);
  return out.filter((e) => e.value || e.pattern || e.imageSrc);
}

/**
 * A picture is shown, or its value is written out: a file on another host as a link to it
 * (never loaded), a file that is missing and anything that is not a picture address as text.
 */
function imageExpectation(image, siteDir, baseUrl) {
  if (!image) return null;
  if (/^data:image\//i.test(image)) return { field: 'image', imageSrc: image };
  let url;
  try {
    url = new URL(image, new URL('site.json', baseUrl));
  } catch {
    return { field: 'image as given', value: image };
  }
  if (!/^https?:$/.test(url.protocol)) return { field: 'image as given', value: image };
  if (url.origin === new URL(baseUrl).origin) {
    const file = join(siteDir, decodeURIComponent(url.pathname));
    return existsSync(file) ? { field: 'image', imageSrc: url.href } : { field: 'missing image as given', value: image };
  }
  return { field: 'image link', value: image, selector: `a[href="${CSS_escape(url.href)}"]` };
}

const CSS_escape = (s) => s.replace(/["\\]/g, '\\$&');

/** Distinctive texts of the public site.json; none may remain when other data is loaded. */
function publicTexts(data) {
  const c = data.company;
  return [c.name, c.tagline, ...paragraphs(c.about), ...data.projects.flatMap((p) => [p.name, p.tagline, p.summary])]
    .map(str)
    .filter((s) => s.length >= 4);
}

function dataImageUrls(data, baseUrl) {
  const urls = new Set();
  for (const p of list(data.projects)) {
    try {
      if (str(p.image)) urls.add(new URL(str(p.image), new URL('site.json', baseUrl)).href);
    } catch {
      // not a URL, nothing will be requested
    }
  }
  return urls;
}

// ---------- browser ----------

async function openWidth(browser, viewport, baseUrl, allowedToFail) {
  const context = await browser.newContext({ viewport });
  const outside = [];
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    outside.push(url.href);
    return route.abort();
  });
  const page = await context.newPage();
  let log;
  page.on('pageerror', (error) => log.errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400 && !allowedToFail.has(response.url())) log.failed.push(`${response.status()} ${response.url()}`);
  });
  page.on('requestfailed', (request) => {
    const url = request.url();
    if (!allowedToFail.has(url) && new URL(url).hostname === '127.0.0.1') log.failed.push(`${request.failure()?.errorText} ${url}`);
  });
  page.on('requestfinished', (request) => {
    if (allowedToFail.has(request.url())) return;
    log.sizes.push(request.sizes().then((s) => s.responseBodySize, () => 0));
  });

  async function visit(hash) {
    log = { errors: [], failed: [], sizes: [], outside: [] };
    outside.length = 0;
    await page.goto('about:blank');
    await page.goto(baseUrl + hash, { waitUntil: 'load' });
    const rendered = await page
      .waitForFunction(() => document.documentElement.dataset.state, null, { timeout: 10_000 })
      .then(() => true, () => false);
    if (rendered) {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 10_000 }).catch(() => {});
    }
    const bytes = (await Promise.all(log.sizes)).reduce((a, b) => a + b, 0);
    return { ...log, outside: [...outside], bytes, rendered };
  }

  return { page, visit, close: () => context.close() };
}

async function checkPage(tab, set, width, hash, label, options) {
  const result = await tab.visit(hash);
  const say = (level, check, message) => record(level, check, set.name, label, width, message);
  if (!result.rendered) say('fail', 'gate #1', 'page did not finish rendering');
  result.errors.forEach((e) => say('fail', 'gate #4', `uncaught error: ${e}`));
  result.failed.forEach((f) => say('fail', 'gate #4', `failed request: ${f}`));
  result.outside.forEach((u) => say('fail', 'gate #5', `request outside 127.0.0.1: ${u}`));
  const { fails, warns } = await tab.page.evaluate(inspectPage, options);
  fails.forEach((f) => say('fail', f.check, f.message));
  warns.forEach((w) => say('warn', w.check, w.message));
  return result;
}

/**
 * The tab survives addresses changing fast (a crash here once came from screen changes that
 * piled up), quick theme switches and reloads, and always ends on the screen of its address.
 */
async function checkQuickChanges(browser, set, viewport, baseUrl) {
  const say = (level, check, message) => record(level, check, set.name, 'quick changes', viewport.width, message);
  const context = await browser.newContext({ viewport, reducedMotion: 'no-preference' });
  await context.route('**/*', (route) => (new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
  const page = await context.newPage();
  let crashed = false;
  page.on('crash', () => (crashed = true));
  page.on('pageerror', (error) => say('fail', 'gate #4', `uncaught error: ${error.message}`));
  const ids = list(set.data.projects).map((p) => str(p.id)).filter(Boolean);
  try {
    await page.goto(baseUrl + '#/');
    await page.waitForFunction(() => document.documentElement.dataset.state, null, { timeout: 10_000 });
    // 40 or more address changes, 50 to 400 ms apart.
    const route = [...ids, ...ids, ...ids].slice(0, Math.max(40, ids.length * 2));
    for (let i = 0; i < route.length && !crashed; i++) {
      await page.goto(`${baseUrl}#/projects/${encodeURIComponent(route[i])}`);
      await page.waitForTimeout(50 + ((i * 89) % 351));
      if (i % 9 === 4) await page.goBack().catch(() => {});
    }
    // Theme switches, many of them pressed faster than one change takes (760 ms).
    for (let i = 0; i < 24 && !crashed; i++) {
      await page.locator('.site-header__theme > button').click({ timeout: 2000 });
      await page.locator('.menu__item').nth([1, 2, 0][i % 3]).click({ timeout: 2000 });
      await page.waitForTimeout(30 + ((i * 37) % 200));
    }
    // Reloads in a row, on home and straight onto a project.
    for (let i = 0; i < 6 && !crashed; i++) {
      await page.goto(baseUrl + (i % 2 && ids[0] ? `#/projects/${encodeURIComponent(ids[0])}` : '#/'));
      await page.reload();
      const ready = await page.waitForFunction(() => document.documentElement.dataset.state, null, { timeout: 10_000 }).then(() => true, () => false);
      if (!ready) say('fail', 'gate #1', 'the page stayed on loading after a reload');
    }
    if (!crashed) {
      await page.waitForTimeout(1200);
      const shown = await page.evaluate(() => Boolean(document.querySelector('#app h1')) && document.getElementById('loading') === null);
      if (!shown) say('fail', 'gate #1', 'the last screen was not drawn');
    }
  } catch (error) {
    if (!crashed) say('fail', 'gate #4', `quick changes stopped: ${String(error.message).split(/\r?\n/)[0]}`);
  }
  if (crashed) say('fail', 'gate #4', 'the tab crashed');
  await context.close();
}

/**
 * Home → project → home, by the address and by the back button, each step drawn before the
 * next. A second drawing of home once threw "before initialization" in a promise nobody
 * awaited, which the quick changes above never waited long enough to see. Where the list has
 * its strip (search shown, narrower than 1200 px), the strip names the group scrolled into.
 */
async function checkRoundTrip(browser, set, viewport, baseUrl) {
  const say = (level, check, message) => record(level, check, set.name, 'home → project → home', viewport.width, message);
  const projects = list(set.data.projects).filter((p) => str(p.id));
  if (projects.length === 0) return;
  const context = await browser.newContext({ viewport, reducedMotion: 'no-preference' });
  await context.route('**/*', (route) => (new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
  const page = await context.newPage();
  page.on('pageerror', (error) => say('fail', 'gate #4', `uncaught error: ${error.message}`));
  const hrefs = projects.map((p) => `#/projects/${encodeURIComponent(str(p.id))}`);
  const setHash = (hash) => page.evaluate((to) => (location.hash = to), hash);
  const onProject = () => page.waitForSelector('#app > main.pp', { timeout: 5000 });
  // Home is drawn again once it has as many cards as the first load had.
  let cards = 0;
  const onHome = () =>
    page.waitForFunction((n) => document.querySelector('#app > main.home') && document.querySelectorAll('.home-results .home-card').length >= n, cards, {
      timeout: 5000,
    });
  const strip = async (how) => {
    if (projects.length < 4 || viewport.width >= 1200) return;
    const groups = await page.evaluate(() => document.querySelectorAll('.home-results > .home-group').length);
    for (let i = 0; i < Math.min(groups, 2); i++) {
      const title = await page.evaluate((index) => {
        const group = document.querySelectorAll('.home-results > .home-group')[index];
        const box = group.getBoundingClientRect();
        window.scrollTo({ top: box.top + scrollY - 100 + Math.max(0, Math.min(400, box.height - innerHeight / 2)), behavior: 'instant' });
        return group.querySelector('.home-group__title')?.textContent ?? '';
      }, i);
      const shown = await page
        .waitForFunction(
          (name) => {
            const bar = document.querySelector('.home-bar');
            return bar?.classList.contains('is-shown') && !bar.querySelector('.home-bar__group')?.hidden && bar.querySelector('.home-bar__name')?.textContent === name;
          },
          title,
          { timeout: 3000 },
        )
        .then(() => true, () => false);
      if (!shown) say('fail', 'list strip', `after ${how}, the strip does not name group ${i + 1} ("${title}") when scrolled into it`);
    }
  };
  try {
    await page.goto(baseUrl + '#/');
    await page.waitForFunction(() => document.documentElement.dataset.state, null, { timeout: 10_000 });
    cards = await page.evaluate(() => document.querySelectorAll('.home-results .home-card').length);
    await setHash(hrefs[0]);
    await onProject();
    await setHash('#/');
    await onHome();
    await strip('going home by the address');
    await setHash(hrefs[hrefs.length - 1]);
    await onProject();
    await page.goBack();
    await onHome();
    await strip('going back');
    await page.goForward();
    await onProject();
    await page.goBack();
    await onHome();
    await page.waitForTimeout(300);
  } catch (error) {
    say('fail', 'gate #1', `home → project → home stopped: ${String(error.message).split(/\r?\n/)[0]}`);
  }
  await context.close();
}

// ---------- main ----------

async function main() {
  const root = process.cwd();
  if (!args.includes('--no-build')) {
    const build = spawnSync('npm', ['run', 'build'], { stdio: 'inherit', shell: true });
    if (build.status !== 0) process.exit(1);
  }
  const info = [];

  // Check 1 and 8: the archive and its size, unpacked the way the judges do it.
  const fileCount = zipFolder(join(root, 'dist'), join(root, 'dist.zip'));
  const siteDir = mkdtempSync(join(tmpdir(), 'gate-'));
  const files = unzipSync(readFileSync(join(root, 'dist.zip')));
  let distBytes = 0;
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(siteDir, name)), { recursive: true });
    writeFileSync(join(siteDir, name), content);
    distBytes += content.length;
  }
  if (!files['index.html']) record('fail', 'gate #1', 'dist.zip', '-', null, 'index.html is not at the root of the archive');
  if (distBytes > MAX_DIST) record('fail', 'gate #8', 'dist.zip', '-', null, `dist is ${(distBytes / 1048576).toFixed(1)} MB, limit 15 MB`);
  info.push(`dist: ${fileCount} files, ${(distBytes / 1024).toFixed(0)} KB (limit 15 MB)`);

  const publicData = JSON.parse(readFileSync(join(root, 'public/site.json'), 'utf8'));
  const sets = [
    { name: 'public', data: publicData },
    { name: 'stress', data: JSON.parse(readFileSync(join(root, 'tests/fixtures/site.stress.json'), 'utf8')) },
    ...generateSets(),
  ].filter((s) => !onlySet || s.name.includes(onlySet));
  const forbidden = publicTexts(publicData);

  const server = await startServer(siteDir);
  const browser = await chromium.launch();
  try {
    for (const set of sets) {
      writeFileSync(join(siteDir, 'site.json'), JSON.stringify(set.data));
      const forbid = set.name === 'public' ? [] : forbidden;
      const projects = list(set.data.projects);
      const allowedToFail = dataImageUrls(set.data, server.url);
      const started = Date.now();

      await Promise.all(
        VIEWPORTS.map(async (viewport) => {
          const tab = await openWidth(browser, viewport, server.url, allowedToFail);
          const width = viewport.width;
          const home = await checkPage(tab, set, width, '#/', 'home', {
            expect: homeExpectations(set.data),
            forbid,
            mode: 'home',
          });
          if (width === VIEWPORTS[0].width) {
            info.push(`${set.name}: first load of home ${(home.bytes / 1024).toFixed(0)} KB (limit 1500 KB)`);
            if (home.bytes > MAX_FIRST_LOAD) record('fail', 'gate #8', set.name, 'home', width, `first load is ${(home.bytes / 1024).toFixed(0)} KB`);
          }
          for (const p of projects) {
            await checkPage(tab, set, width, `#/projects/${encodeURIComponent(p.id)}`, `#/projects/${p.id}`, {
              expect: projectExpectations(p, set.data, siteDir, server.url),
              forbid,
              mode: 'project',
            });
          }
          await tab.close();
        }),
      );
      info.push(`${set.name}: home and ${projects.length} project pages × ${VIEWPORTS.length} widths in ${((Date.now() - started) / 1000).toFixed(0)} s`);
      await Promise.all([VIEWPORTS[0], VIEWPORTS[2]].map((viewport) => checkQuickChanges(browser, set, viewport, server.url)));
      info.push(`${set.name}: quick address changes, theme switches and reloads at 360 and 1440`);
      await Promise.all([VIEWPORTS[0], VIEWPORTS[2]].map((viewport) => checkRoundTrip(browser, set, viewport, server.url)));
      info.push(`${set.name}: home → project → home by the address and by the back button at 360 and 1440`);
    }

    // Pages without data: an unknown project, a broken and a missing site.json.
    const special = { name: 'states', data: { company: {}, projects: [] } };
    writeFileSync(join(siteDir, 'site.json'), JSON.stringify(publicData));
    const tab = await openWidth(browser, VIEWPORTS[0], server.url, new Set([`${server.url}site.json`]));
    const notFound = { expect: [{ field: 'link back home', value: '', selector: 'a[href="#/"], a[href="./#/"], a[href="./"]' }], forbid: [], mode: 'project' };
    await checkPage(tab, special, 360, '#/projects/no-such-project', 'unknown project', notFound);
    for (const [label, write] of [
      ['broken site.json', () => writeFileSync(join(siteDir, 'site.json'), '{"company": {"name": "Broken')],
      ['missing site.json', () => rmSync(join(siteDir, 'site.json'))],
    ]) {
      write();
      await checkPage(tab, special, 360, '#/', label, { expect: [{ field: 'error message', selector: 'h1', value: '' }], forbid: [], mode: 'project' });
    }
    await tab.close();
    info.push('states: unknown project, broken site.json, missing site.json');
  } finally {
    await browser.close();
    await server.close();
    rmSync(siteDir, { recursive: true, force: true });
  }

  const passed = printReport(info);
  let swept = true;
  if (!args.includes('--no-sweep')) {
    console.log('\nSweep of every path (Chromium, 360 and 1440):');
    const sweep = spawnSync(process.execPath, ['scripts/sweep.mjs', '--no-build', '--quick', ...(onlySet ? ['--sets', onlySet] : [])], { stdio: 'inherit' });
    swept = sweep.status === 0;
  }
  process.exit(passed && swept ? 0 : 1);
}

await main();
