import fs from 'node:fs';
import path from 'node:path';
import { RESULTS_DIR, readAllResults, type AxeResult, type KeyboardResult, type TaskResult } from './results.ts';
import { TASKS } from './tasks.ts';
import { REPO_ROOT, VARIANTS } from './variants.ts';

/** Wilson score interval for a binomial proportion (95%). */
export function wilson(passes: number, n: number): { rate: number; low: number; high: number } {
  if (n === 0) return { rate: 0, low: 0, high: 0 };
  const z = 1.96;
  const p = passes / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return { rate: p, low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

interface AgentRow {
  agent: string;
  model: string;
  variant: string;
  runs: number;
  passes: number;
  rate: number;
  ciLow: number;
  ciHigh: number;
  /** Runs where the agent said it succeeded but the app state says it failed. */
  falseSuccess: number;
  avgSteps: number;
  avgActions: number;
  tokens: number;
  byTask: Record<string, { runs: number; passes: number }>;
}

interface A11yRow {
  variant: string;
  axeViolationTypes: number;
  axeAffectedNodes: number;
  bySeverity: Record<string, number>;
  statesScanned: number;
  keyboard: { trap: number; 'no-focus-indicator': number; unreachable: number };
  topViolations: { id: string; help: string; impact: string | null; nodes: number; states: string[] }[];
}

function latestPerKey<T extends { runId: string; timestamp: string }>(items: T[], key: (t: T) => string): T[] {
  const best = new Map<string, T>();
  for (const it of items) {
    const k = key(it);
    const cur = best.get(k);
    if (!cur || it.timestamp > cur.timestamp) best.set(k, it);
  }
  return [...best.values()];
}

export function buildReport(): { summaryFile: string; htmlFile: string } {
  const all = readAllResults();
  const tasks = all.filter((r): r is TaskResult => r.type === 'task');
  const axe = latestPerKey(all.filter((r): r is AxeResult => r.type === 'axe'), (r) => `${r.variant}|${r.state}`);
  const kb = latestPerKey(all.filter((r): r is KeyboardResult => r.type === 'keyboard'), (r) => `${r.variant}|${r.route}`);

  // Oracle: latest verdict per variant/task.
  const oracle = latestPerKey(tasks.filter((t) => t.agent === 'oracle'), (t) => `${t.variant}|${t.taskId}`);

  // Agents.
  const groups = new Map<string, TaskResult[]>();
  for (const t of tasks.filter((t) => t.agent !== 'oracle')) {
    const k = `${t.agent}|${t.model}|${t.variant}`;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const agentRows: AgentRow[] = [...groups.values()].map((rs) => {
    const passes = rs.filter((r) => r.pass).length;
    const ci = wilson(passes, rs.length);
    const byTask: AgentRow['byTask'] = {};
    for (const r of rs) {
      byTask[r.taskId] ??= { runs: 0, passes: 0 };
      byTask[r.taskId]!.runs++;
      if (r.pass) byTask[r.taskId]!.passes++;
    }
    return {
      agent: rs[0]!.agent,
      model: rs[0]!.model,
      variant: rs[0]!.variant,
      runs: rs.length,
      passes,
      rate: ci.rate,
      ciLow: ci.low,
      ciHigh: ci.high,
      falseSuccess: rs.filter((r) => r.claimedSuccess === true && !r.pass).length,
      avgSteps: rs.reduce((s, r) => s + r.steps, 0) / rs.length,
      avgActions: rs.reduce((s, r) => s + (r.actions ?? 0), 0) / rs.length,
      tokens: rs.reduce((s, r) => s + r.inputTokens + r.outputTokens, 0),
      byTask,
    };
  });
  agentRows.sort((a, b) => a.model.localeCompare(b.model) || b.rate - a.rate);

  const a11yRows: A11yRow[] = VARIANTS.map((v) => {
    const scans = axe.filter((a) => a.variant === v.id);
    const byId = new Map<string, A11yRow['topViolations'][number]>();
    const bySeverity: Record<string, number> = {};
    let nodes = 0;
    for (const s of scans) {
      for (const viol of s.violations) {
        nodes += viol.nodes;
        const e = byId.get(viol.id) ?? { id: viol.id, help: viol.help, impact: viol.impact, nodes: 0, states: [] };
        e.nodes += viol.nodes;
        if (!e.states.includes(s.state)) e.states.push(s.state);
        byId.set(viol.id, e);
      }
    }
    for (const e of byId.values()) bySeverity[e.impact ?? 'unknown'] = (bySeverity[e.impact ?? 'unknown'] ?? 0) + 1;
    const keyboard = { trap: 0, 'no-focus-indicator': 0, unreachable: 0 };
    for (const k of kb.filter((k) => k.variant === v.id)) for (const i of k.issues) keyboard[i.kind]++;
    return {
      variant: v.id,
      axeViolationTypes: byId.size,
      axeAffectedNodes: nodes,
      bySeverity,
      statesScanned: scans.length,
      keyboard,
      topViolations: [...byId.values()].sort((a, b) => b.nodes - a.nodes),
    };
  });

  const summary = {
    generatedAt: new Date().toISOString(),
    variants: VARIANTS.map(({ id, label, library }) => ({ id, label, library })),
    tasks: TASKS.map(({ id, title, components, prompt }) => ({ id, title, components, prompt })),
    oracle: oracle.map(({ variant, taskId, pass, reason }) => ({ variant, taskId, pass, reason })),
    agents: agentRows,
    accessibility: a11yRows,
  };

  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const summaryFile = path.join(RESULTS_DIR, 'summary.json');
  fs.writeFileSync(summaryFile, JSON.stringify(summary, null, 2));

  const siteDir = path.join(REPO_ROOT, 'site');
  fs.mkdirSync(siteDir, { recursive: true });
  const htmlFile = path.join(siteDir, 'index.html');
  fs.writeFileSync(htmlFile, renderHtml(summary));
  return { summaryFile, htmlFile };
}

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pct = (x: number) => `${Math.round(x * 100)}%`;

function renderHtml(s: ReturnType<typeof JSON.parse>): string {
  const variantLabel = (id: string) => s.variants.find((v: { id: string }) => v.id === id)?.label ?? id;

  const oracleRows = s.tasks
    .map(
      (t: { id: string; title: string }) =>
        `<tr><th scope="row">${esc(t.title)}</th>${s.variants
          .map((v: { id: string }) => {
            const o = s.oracle.find((x: { variant: string; taskId: string }) => x.variant === v.id && x.taskId === t.id);
            return `<td>${o ? (o.pass ? '✓ solvable' : `✗ ${esc(o.reason)}`) : '—'}</td>`;
          })
          .join('')}</tr>`,
    )
    .join('');

  const agentTable = s.agents.length
    ? `<table><caption>Task success by agent and component library (95% Wilson interval)</caption>
<thead><tr><th scope="col">Model</th><th scope="col">Library</th><th scope="col">Success</th><th scope="col">95% CI</th><th scope="col">Runs</th><th scope="col">False "done"</th><th scope="col">Avg actions</th><th scope="col">Avg model calls</th><th scope="col">Tokens</th></tr></thead>
<tbody>${s.agents
        .map(
          (r: AgentRow) =>
            `<tr><td>${esc(r.model)}</td><td>${esc(variantLabel(r.variant))}</td><td><strong>${pct(r.rate)}</strong></td><td>${pct(r.ciLow)}–${pct(r.ciHigh)}</td><td>${r.runs}</td><td>${r.falseSuccess}</td><td>${r.avgActions.toFixed(1)}</td><td>${r.avgSteps.toFixed(1)}</td><td>${r.tokens.toLocaleString('en-US')}</td></tr>`,
        )
        .join('')}</tbody></table>
<table><caption>Success by task</caption><thead><tr><th scope="col">Model / library</th>${s.tasks
        .map((t: { title: string }) => `<th scope="col">${esc(t.title)}</th>`)
        .join('')}</tr></thead><tbody>${s.agents
        .map(
          (r: AgentRow) =>
            `<tr><th scope="row">${esc(r.model)} · ${esc(variantLabel(r.variant))}</th>${s.tasks
              .map((t: { id: string }) => {
                const c = r.byTask[t.id];
                return `<td>${c ? `${c.passes}/${c.runs}` : '—'}</td>`;
              })
              .join('')}</tr>`,
        )
        .join('')}</tbody></table>`
    : '<p>No agent runs yet. Run <code>npm run agent -- --model provider:model-id</code>.</p>';

  const a11y = s.accessibility
    .map(
      (r: A11yRow) => `<section><h3>${esc(variantLabel(r.variant))}</h3>
<p>${r.axeViolationTypes} axe rule violations across ${r.statesScanned} UI states (${r.axeAffectedNodes} affected elements). Keyboard walker: ${r.keyboard.trap} traps, ${r.keyboard.unreachable} unreachable controls, ${r.keyboard['no-focus-indicator']} controls without a detected focus indicator.</p>
${
  r.topViolations.length
    ? `<table><thead><tr><th scope="col">Rule</th><th scope="col">Impact</th><th scope="col">Elements</th><th scope="col">States</th></tr></thead><tbody>${r.topViolations
        .map((v) => `<tr><td>${esc(v.help)} <code>${esc(v.id)}</code></td><td>${esc(v.impact)}</td><td>${v.nodes}</td><td>${esc(v.states.join(', '))}</td></tr>`)
        .join('')}</tbody></table>`
    : '<p>No axe violations found.</p>'
}</section>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>agent-ui-bench results</title>
<style>
body{font-family:system-ui,sans-serif;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#1c1c1c;line-height:1.5}
table{border-collapse:collapse;width:100%;margin:1rem 0 2rem;font-size:.92rem}
caption{text-align:left;font-weight:600;padding:.5rem 0}
th,td{border-bottom:1px solid #ddd;padding:.4rem .6rem;text-align:left;vertical-align:top}
thead th{background:#f3f4f6}
code{background:#f3f4f6;padding:0 .25rem;border-radius:3px}
.muted{color:#555}
</style></head><body>
<h1>agent-ui-bench</h1>
<p class="muted">Can AI browser agents complete everyday tasks on popular UI component libraries, and does accessibility predict it? Generated ${esc(s.generatedAt)}.</p>
<h2>Agent results</h2>${agentTable}
<h2>Accessibility</h2>${a11y}
<h2>Task validity (oracle)</h2>
<p class="muted">Each task is solved by a hand-written script on every library, proving failures come from the agent or the UI, not a broken task.</p>
<table><thead><tr><th scope="col">Task</th>${s.variants.map((v: { label: string }) => `<th scope="col">${esc(v.label)}</th>`).join('')}</tr></thead><tbody>${oracleRows}</tbody></table>
</body></html>`;
}
