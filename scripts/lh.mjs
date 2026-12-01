// Lighthouse with its default mobile preset, as the judges score it: Performance and
// Accessibility on home and one project page, served from dist/ like the gate does.
//   npm run lh                  build, then measure
//   npm run lh -- --no-build    measure the current dist/
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import lighthouse from 'lighthouse';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';

const PORT = 9333;

if (!process.argv.includes('--no-build')) {
  const build = spawnSync('npm', ['run', 'build'], { stdio: 'inherit', shell: true });
  if (build.status !== 0) process.exit(1);
}

const firstId = JSON.parse(readFileSync('dist/site.json', 'utf8')).projects?.[0]?.id;
const server = await startServer('dist');
const browser = await chromium.launch({ args: [`--remote-debugging-port=${PORT}`] });

const pages = [
  ['home', server.url],
  [`project ${firstId}`, `${server.url}#/projects/${encodeURIComponent(firstId)}`],
];
const scores = [];
try {
  for (const [name, url] of pages) {
    const { lhr } = await lighthouse(url, {
      port: PORT,
      output: 'json',
      logLevel: 'error',
      onlyCategories: ['performance', 'accessibility'],
    });
    const perf = Math.round(lhr.categories.performance.score * 100);
    const a11y = Math.round(lhr.categories.accessibility.score * 100);
    scores.push(perf, a11y);
    console.log(`${name}: performance ${perf}, accessibility ${a11y}`);
    for (const audit of Object.values(lhr.audits)) {
      if (audit.score !== null && audit.score < 0.9 && audit.scoreDisplayMode !== 'informative') {
        console.log(`  ${audit.id}: ${audit.displayValue ?? audit.title}`);
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(`mean: ${(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)}`);
