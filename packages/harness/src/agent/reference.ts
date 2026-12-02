import { generateText, hasToolCall, stepCountIs, tool, type LanguageModel, type ModelMessage } from 'ai';
import { z } from 'zod';
import type { Page } from 'playwright';

/**
 * Reference agent: a deliberately simple, transparent agent loop.
 * It sees the page only through Playwright's AI-mode aria snapshot (the same
 * representation Playwright MCP gives models) and acts through element refs.
 * Keeping it simple matters: the benchmark measures the UI, so the agent
 * should be a fixed, documented instrument rather than a tuned product.
 */

export const SYSTEM_PROMPT = `You are a web agent operating a real website in a browser on behalf of a user.
You cannot see the screen. After every action you receive an accessibility snapshot of the page in YAML.
Interactive elements carry references like [ref=e12]; pass the ref to tools to act on that element.
Work step by step. Prefer the page's own controls. If an action does not have the effect you expected, look at the new snapshot and try another approach.
When the task is complete, call done with success=true. If you are certain you cannot complete it, call done with success=false.`;

const MAX_SNAPSHOT_CHARS = 24_000;
const SNAPSHOT_MARKER = '\n\nCurrent page snapshot:\n';
const DROPPED = '\n\n(older snapshot omitted; see the latest one)';

function stripSnapshot(text: string): string {
  const i = text.indexOf(SNAPSHOT_MARKER);
  return i === -1 ? text : text.slice(0, i) + DROPPED;
}

/**
 * Keep only the most recent page snapshot in the conversation. Older snapshots
 * are stale (the page has changed since) and resending them makes token use
 * grow quadratically with task length. The agent keeps its full action
 * history; it just sees the page as it is now, like most browser agents.
 */
export function keepLatestSnapshot(messages: ModelMessage[]): ModelMessage[] {
  let lastWithSnapshot = -1;
  messages.forEach((m, i) => {
    if (JSON.stringify(m.content).includes('Current page snapshot:')) lastWithSnapshot = i;
  });
  return messages.map((m, i) => {
    if (i === lastWithSnapshot) return m;
    if (m.role === 'user' && typeof m.content === 'string') return { ...m, content: stripSnapshot(m.content) };
    if (m.role === 'tool') {
      return {
        ...m,
        content: m.content.map((part) =>
          part.type === 'tool-result' && part.output.type === 'text'
            ? { ...part, output: { ...part.output, value: stripSnapshot(part.output.value) } }
            : part,
        ),
      };
    }
    return m;
  });
}

export async function snapshot(page: Page): Promise<string> {
  const snap = await page.ariaSnapshot({ mode: 'ai' });
  return snap.length > MAX_SNAPSHOT_CHARS ? `${snap.slice(0, MAX_SNAPSHOT_CHARS)}\n… (snapshot truncated)` : snap;
}

const KEY_ALIASES: Record<string, string> = {
  ctrl: 'Control', control: 'Control', cmd: 'Meta', command: 'Meta', meta: 'Meta', win: 'Meta',
  alt: 'Alt', option: 'Alt', opt: 'Alt', shift: 'Shift', enter: 'Enter', return: 'Enter',
  esc: 'Escape', escape: 'Escape', tab: 'Tab', space: 'Space', backspace: 'Backspace', delete: 'Delete',
  del: 'Delete', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
  arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight',
  home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown',
};

/**
 * Models write keys many ways ("CTRL+A", "ctrl+a", "Cmd+A", "esc"). Normalize to
 * Playwright's names so the harness never rejects a reasonable key press: a
 * rejected key would be the harness's failure, not the UI's.
 */
export function normalizeKey(key: string): string {
  return key
    .split('+')
    .map((part) => {
      const p = part.trim();
      const alias = KEY_ALIASES[p.toLowerCase()];
      if (alias) return alias;
      return p.length === 1 ? p.toLowerCase() : p;
    })
    .join('+');
}

export interface AgentOutcome {
  claimedSuccess: boolean | null;
  summary: string;
  /** Model calls (one call can request several actions). */
  steps: number;
  /** Browser actions performed (click, type, select, key), excluding done. */
  actionCount: number;
  inputTokens: number;
  outputTokens: number;
  actions: { tool: string; input: unknown; result: string }[];
}

export async function runReferenceAgent(opts: {
  page: Page;
  model: LanguageModel;
  task: string;
  maxSteps: number;
  /** Called after each action, for live progress output. */
  onAction?: (line: string) => void;
  /** Give up on the whole task after this long (default 5 minutes). */
  timeoutMs?: number;
}): Promise<AgentOutcome> {
  const { page } = opts;
  const actions: AgentOutcome['actions'] = [];
  let claimed: boolean | null = null;
  let summary = '';

  const act = async (name: string, input: unknown, fn: () => Promise<void>): Promise<string> => {
    let note = 'ok';
    try {
      await fn();
      await page.waitForTimeout(150); // let UI transitions settle
    } catch (err) {
      note = `error: ${(err as Error).message.split('\n')[0]}`;
    }
    const out = `${note}${SNAPSHOT_MARKER}${await snapshot(page)}`;
    actions.push({ tool: name, input, result: note });
    opts.onAction?.(`step ${actions.length}: ${name} ${JSON.stringify(input)} -> ${note}`);
    return out;
  };

  const ACTION_TIMEOUT = 5_000;
  const tools = {
    click: tool({
      description: 'Click an element.',
      inputSchema: z.object({ ref: z.string().describe('Element ref from the snapshot, e.g. e12') }),
      execute: ({ ref }) => act('click', { ref }, () => page.getByRef(ref).click({ timeout: ACTION_TIMEOUT })),
    }),
    type: tool({
      description: 'Replace the text in a text field with the given text.',
      inputSchema: z.object({ ref: z.string(), text: z.string() }),
      execute: ({ ref, text }) => act('type', { ref, text }, () => page.getByRef(ref).fill(text, { timeout: ACTION_TIMEOUT })),
    }),
    select_option: tool({
      description: 'Choose option(s) in a native <select> element (role combobox or listbox with options).',
      inputSchema: z.object({ ref: z.string(), values: z.array(z.string()).min(1).describe('Option labels or values') }),
      execute: ({ ref, values }) =>
        act('select_option', { ref, values }, async () => {
          await page.getByRef(ref).selectOption(values.map((v) => ({ label: v })), { timeout: ACTION_TIMEOUT }).catch(async () => {
            await page.getByRef(ref).selectOption(values, { timeout: ACTION_TIMEOUT });
          });
        }),
    }),
    press_key: tool({
      description: 'Press a key (e.g. Enter, Escape, Tab, ArrowDown, ArrowRight, Home, End) on the focused element, or on an element if ref is given.',
      inputSchema: z.object({ key: z.string(), ref: z.string().optional() }),
      execute: ({ key, ref }) =>
        act('press_key', { key, ref }, () =>
          ref
            ? page.getByRef(ref).press(normalizeKey(key), { timeout: ACTION_TIMEOUT })
            : page.keyboard.press(normalizeKey(key)),
        ),
    }),
    done: tool({
      description: 'Finish the task. success=true if the task is complete, false if it cannot be completed.',
      inputSchema: z.object({ success: z.boolean(), summary: z.string() }),
      execute: async ({ success, summary: s }) => {
        claimed = success;
        summary = s;
        actions.push({ tool: 'done', input: { success, summary: s }, result: 'ok' });
        opts.onAction?.(`step ${actions.length}: done (success=${success}) ${s}`);
        return 'Task ended.';
      },
    }),
  };

  const result = await generateText({
    model: opts.model,
    system: SYSTEM_PROMPT,
    prompt: `Task: ${opts.task}${SNAPSHOT_MARKER}${await snapshot(page)}`,
    tools,
    stopWhen: [stepCountIs(opts.maxSteps), hasToolCall('done')],
    prepareStep: ({ messages }) => ({ messages: keepLatestSnapshot(messages) }),
    temperature: 0,
    // Free tiers allow only a few requests per minute; the SDK backs off and retries on 429s.
    maxRetries: Number(process.env.AUB_MAX_RETRIES ?? 5),
    abortSignal: AbortSignal.timeout(opts.timeoutMs ?? Number(process.env.AUB_TASK_TIMEOUT_MS ?? 300_000)),
  });

  return {
    claimedSuccess: claimed,
    summary,
    steps: result.steps.length,
    actionCount: actions.filter((a) => a.tool !== 'done').length,
    inputTokens: result.totalUsage.inputTokens ?? 0,
    outputTokens: result.totalUsage.outputTokens ?? 0,
    actions,
  };
}
