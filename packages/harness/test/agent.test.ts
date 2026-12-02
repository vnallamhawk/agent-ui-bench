import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { MockLanguageModelV4 } from 'ai/test';
import type { Browser } from 'playwright';
import { launchBrowser } from '../src/browser.ts';
import { runReferenceAgent } from '../src/agent/reference.ts';

let browser: Browser;
before(async () => { browser = await launchBrowser(); });
after(async () => { await browser.close(); });

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};

test('agent sends only the latest page snapshot to the model', async () => {
  const page = await (await browser.newContext()).newPage();
  await page.setContent('<main><label>Name <input></label><button>Go</button></main>');
  let turn = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      turn++;
      const call = turn < 4
        ? { toolName: 'press_key', input: JSON.stringify({ key: 'Tab' }) }
        : { toolName: 'done', input: JSON.stringify({ success: true, summary: 'x' }) };
      return {
        content: [{ type: 'tool-call', toolCallId: `c${turn}`, ...call }],
        finishReason: { unified: 'tool-calls', raw: 'tool_use' },
        usage,
        warnings: [],
      };
    },
  });
  const out = await runReferenceAgent({ page, model, task: 'test task', maxSteps: 10 });
  assert.equal(out.claimedSuccess, true);
  assert.equal(out.steps, 4);
  for (const call of model.doGenerateCalls) {
    const text = JSON.stringify(call.prompt);
    assert.equal(text.split('Current page snapshot:').length - 1, 1, 'exactly one snapshot per model call');
    assert.ok(text.includes('test task'), 'task text is kept');
  }
  // Older turns keep their action notes even though their snapshots were dropped.
  const last = JSON.stringify(model.doGenerateCalls.at(-1)!.prompt);
  assert.ok(last.includes('older snapshot omitted'));
});

test('key names from models are normalized to Playwright names', async () => {
  const { normalizeKey } = await import('../src/agent/reference.ts');
  assert.equal(normalizeKey('CTRL+A'), 'Control+a');
  assert.equal(normalizeKey('cmd+shift+Z'), 'Meta+Shift+z');
  assert.equal(normalizeKey('esc'), 'Escape');
  assert.equal(normalizeKey('ArrowDown'), 'ArrowDown');
  assert.equal(normalizeKey('Enter'), 'Enter');
});
