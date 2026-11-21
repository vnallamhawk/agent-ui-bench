import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { Browser } from 'playwright';
import { launchBrowser } from '../src/browser.ts';
import { scanAxe, walkKeyboard } from '../src/a11y.ts';
import { wilson } from '../src/report.ts';

let browser: Browser;
before(async () => { browser = await launchBrowser(); });
after(async () => { await browser.close(); });

const BROKEN = `<!doctype html><html lang="en"><head><title>broken</title>
<style>.nofocus:focus{outline:none}</style></head><body><main>
<button>Fine button</button>
<div role="button" onclick="void 0">Div button without tabindex</div>
<button class="nofocus">No focus ring</button>
<div id="trap"><input aria-label="Trap A"><input aria-label="Trap B"></div>
<button>After the trap</button>
<img src="x.png">
<script>
  // Classic focus trap: Tab from the last input always goes back to the first.
  document.querySelector('[aria-label="Trap B"]').addEventListener('keydown', (e) => {
    if (e.key === 'Tab') { e.preventDefault(); document.querySelector('[aria-label="Trap A"]').focus(); }
  });
</script></main></body></html>`;

const GOOD = `<!doctype html><html lang="en"><head><title>good</title></head><body><main>
<button>One</button><a href="#x">Two</a><label>Three <input></label></main></body></html>`;

test('keyboard walker flags unreachable controls, missing focus indicators and traps', async () => {
  const page = await (await browser.newContext()).newPage();
  await page.setContent(BROKEN);
  const { issues } = await walkKeyboard(page);
  const kinds = (k: string) => issues.filter((i) => i.kind === k).map((i) => i.element);
  assert.ok(kinds('unreachable').some((e) => e.includes('Div button')), `unreachable: ${JSON.stringify(issues)}`);
  assert.ok(kinds('no-focus-indicator').some((e) => e.includes('No focus ring')), `focus: ${JSON.stringify(issues)}`);
  assert.ok(kinds('trap').length >= 1, `trap: ${JSON.stringify(issues)}`);
  assert.ok(!kinds('no-focus-indicator').some((e) => e.includes('Fine button')), 'default focus ring should count as visible');
  await page.close();
});

test('keyboard walker reports nothing on a clean page', async () => {
  const page = await (await browser.newContext()).newPage();
  await page.setContent(GOOD);
  const { issues, tabStops } = await walkKeyboard(page);
  assert.equal(tabStops, 3);
  assert.deepEqual(issues, []);
  await page.close();
});

test('axe scan finds a missing alt text', async () => {
  const page = await (await browser.newContext()).newPage();
  await page.setContent(BROKEN);
  const v = await scanAxe(page);
  assert.ok(v.some((x) => x.id === 'image-alt'));
  await page.close();
});

test('wilson interval is sane', () => {
  const w = wilson(7, 10);
  assert.equal(w.rate, 0.7);
  assert.ok(w.low > 0.39 && w.low < 0.42 && w.high > 0.88 && w.high < 0.9);
  assert.deepEqual(wilson(0, 0), { rate: 0, low: 0, high: 0 });
});
