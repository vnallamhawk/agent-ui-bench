import fs from 'node:fs';
import path from 'node:path';
import { Command } from 'commander';
import { CONTEXT_OPTIONS, launchBrowser, openApp, readState } from './browser.ts';
import { scanAxe, walkKeyboard } from './a11y.ts';
import { ORACLES } from './oracle.ts';
import { resolveModel } from './agent/models.ts';
import { runReferenceAgent } from './agent/reference.ts';
import { selectTasks } from './tasks.ts';
import { RESULTS_DIR, ResultWriter, newRunId, type TaskResult } from './results.ts';
import { startServer } from './server.ts';
import { selectVariants } from './variants.ts';
import { buildReport } from './report.ts';
import { REPO_ROOT } from './variants.ts';

// Reasoning models ignore temperature; the SDK warns on every call. Silence it.
(globalThis as { AI_SDK_LOG_WARNINGS?: boolean }).AI_SDK_LOG_WARNINGS = false;

// Load API keys from <repo>/.env if present (KEY=value lines). Real env vars win.
const envFile = path.join(REPO_ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1]! in process.env)) process.env[m[1]!] = m[2]!.replace(/^['"]|['"]$/g, '');
  }
}

const program = new Command()
  .name('agent-ui-bench')
  .description('Benchmark AI browser agents and accessibility across UI component libraries');

program
  .command('oracle')
  .description('Prove every task is solvable on every variant, and scan the hidden UI states the solvers open')
  .option('-v, --variants <ids>', 'comma-separated variant ids, or "all"', 'all')
  .option('-t, --tasks <ids>', 'comma-separated task ids, or "all"', 'all')
  .option('--headed', 'show the browser')
  .action(async (o) => {
    const variants = selectVariants(o.variants);
    const tasks = selectTasks(o.tasks);
    const runId = newRunId('oracle');
    const out = new ResultWriter(runId);
    const server = await startServer(variants);
    const browser = await launchBrowser({ headed: o.headed });
    let failures = 0;
    try {
      for (const v of variants) {
        for (const task of tasks) {
          const solver = ORACLES[v.id]?.[task.id];
          if (!solver) throw new Error(`No oracle solver for ${v.id}/${task.id}`);
          const ctx = await browser.newContext(CONTEXT_OPTIONS);
          const page = await ctx.newPage();
          const started = Date.now();
          let error: string | undefined;
          try {
            await openApp(page, server.urlFor(v), task.route);
            const checkpoint = async (state: string) => {
              out.write({
                type: 'axe',
                runId,
                timestamp: new Date().toISOString(),
                variant: v.id,
                state: `${task.route.slice(2)}:${state}`,
                violations: await scanAxe(page),
              });
            };
            await solver(page, checkpoint);
          } catch (err) {
            error = (err as Error).message.split('\n')[0];
          }
          const verdict = task.check(await readState(page));
          const rec: TaskResult = {
            type: 'task',
            runId,
            timestamp: new Date().toISOString(),
            variant: v.id,
            agent: 'oracle',
            model: 'scripted',
            taskId: task.id,
            repeat: 0,
            pass: !error && verdict.pass,
            reason: error ?? verdict.reason,
            claimedSuccess: null,
            steps: 0,
            durationMs: Date.now() - started,
            inputTokens: 0,
            outputTokens: 0,
            ...(error ? { error } : {}),
          };
          out.write(rec);
          if (!rec.pass) failures++;
          console.log(`${rec.pass ? 'PASS' : 'FAIL'}  ${v.id.padEnd(8)} ${task.id.padEnd(24)} ${rec.pass ? '' : rec.reason}`);
          await ctx.close();
        }
      }
    } finally {
      await browser.close();
      await server.close();
    }
    console.log(`\n${failures === 0 ? 'All tasks solvable.' : `${failures} oracle failure(s).`} Results: ${out.file}`);
    process.exitCode = failures === 0 ? 0 : 1;
  });

program
  .command('a11y')
  .description('Run axe-core and the keyboard walker on each page of each variant')
  .option('-v, --variants <ids>', 'comma-separated variant ids, or "all"', 'all')
  .action(async (o) => {
    const variants = selectVariants(o.variants);
    const runId = newRunId('a11y');
    const out = new ResultWriter(runId);
    const server = await startServer(variants);
    const browser = await launchBrowser();
    try {
      for (const v of variants) {
        for (const route of ['#/book', '#/shop']) {
          const ctx = await browser.newContext(CONTEXT_OPTIONS);
          const page = await ctx.newPage();
          await openApp(page, server.urlFor(v), route);
          const violations = await scanAxe(page);
          out.write({ type: 'axe', runId, timestamp: new Date().toISOString(), variant: v.id, state: `${route.slice(2)}:initial`, violations });
          const kb = await walkKeyboard(page);
          out.write({ type: 'keyboard', runId, timestamp: new Date().toISOString(), variant: v.id, route, ...kb });
          const counts = kb.issues.reduce<Record<string, number>>((m, i) => ({ ...m, [i.kind]: (m[i.kind] ?? 0) + 1 }), {});
          console.log(
            `${v.id.padEnd(8)} ${route.padEnd(7)} axe violations: ${violations.length}  tab stops: ${kb.tabStops}  keyboard issues: ${JSON.stringify(counts)}`,
          );
          await ctx.close();
        }
      }
    } finally {
      await browser.close();
      await server.close();
    }
    console.log(`Results: ${out.file}`);
  });

program
  .command('run')
  .description('Run an AI agent on the tasks')
  .requiredOption('-m, --model <spec>', 'provider:model-id: anthropic:, openai:, google:, groq:, openrouter: (+ model id), or mock:smoke')
  .option('-v, --variants <ids>', 'comma-separated variant ids, or "all"', 'all')
  .option('-t, --tasks <ids>', 'comma-separated task ids, or "all"', 'all')
  .option('-r, --repeats <n>', 'runs per task per variant (agents are non-deterministic; use >= 3 for real results)', '3')
  .option('--trace', 'save a Playwright trace for every run')
  .option('--headed', 'show the browser')
  .action(async (o) => {
    const variants = selectVariants(o.variants);
    const tasks = selectTasks(o.tasks);
    const repeats = Number(o.repeats);
    const model = await resolveModel(o.model);
    const runId = newRunId('agent');
    const out = new ResultWriter(runId);
    const traceDir = path.join(RESULTS_DIR, 'traces', runId);
    fs.mkdirSync(traceDir, { recursive: true });
    const server = await startServer(variants);
    const browser = await launchBrowser({ headed: o.headed });
    try {
      for (const v of variants) {
        for (const task of tasks) {
          for (let r = 0; r < repeats; r++) {
            const ctx = await browser.newContext(CONTEXT_OPTIONS);
            if (o.trace) await ctx.tracing.start({ screenshots: true, snapshots: true });
            const page = await ctx.newPage();
            const started = Date.now();
            let error: string | undefined;
            let outcome: Awaited<ReturnType<typeof runReferenceAgent>> | undefined;
            try {
              await openApp(page, server.urlFor(v), task.route);
              console.log(`…    ${v.id.padEnd(8)} ${task.id.padEnd(24)} #${r}  running`);
              outcome = await runReferenceAgent({
                page,
                model,
                task: task.prompt,
                maxSteps: task.maxSteps,
                onAction: (line) => console.log(`        ${line}`),
              });
            } catch (err) {
              error = (err as Error).message.split('\n')[0];
              // Configuration problems (bad key, unknown model, no credit) are not
              // benchmark results: stop immediately instead of recording failures.
              if (/api[- ]?key|authenticat|unauthori[sz]ed|permission|not[_ ]found_error|model.*not.*found|credit balance|billing|quota|resource_exhausted|rate.?limit|too many requests/i.test(error ?? '')) {
                await ctx.close();
                throw new Error(
                  `Stopped: the model provider rejected the request (${error}).\n` +
                    'Check the API key in .env and the --model id. On a free tier, you may have hit the daily limit: try again tomorrow or use fewer --repeats. No results were recorded for this attempt.',
                );
              }
            }
            const verdict = task.check(await readState(page));
            const base = `${v.id}-${task.id}-${r}`;
            fs.writeFileSync(path.join(traceDir, `${base}.json`), JSON.stringify({ task: task.id, variant: v.id, verdict, outcome, error }, null, 2));
            if (o.trace) await ctx.tracing.stop({ path: path.join(traceDir, `${base}.zip`) });
            const rec: TaskResult = {
              type: 'task',
              runId,
              timestamp: new Date().toISOString(),
              variant: v.id,
              agent: 'reference',
              model: o.model,
              taskId: task.id,
              repeat: r,
              pass: !error && verdict.pass,
              reason: error ?? verdict.reason,
              claimedSuccess: outcome?.claimedSuccess ?? null,
              steps: outcome?.steps ?? 0,
              actions: outcome?.actionCount ?? 0,
              durationMs: Date.now() - started,
              inputTokens: outcome?.inputTokens ?? 0,
              outputTokens: outcome?.outputTokens ?? 0,
              ...(error ? { error } : {}),
            };
            out.write(rec);
            console.log(
              `${rec.pass ? 'PASS' : 'FAIL'}  ${v.id.padEnd(8)} ${task.id.padEnd(24)} #${r}  actions=${rec.actions}  steps=${rec.steps}  tokens=${rec.inputTokens + rec.outputTokens}  claimed=${rec.claimedSuccess}  ${rec.pass ? '' : rec.reason}`,
            );
            await ctx.close();
          }
        }
      }
    } finally {
      await browser.close();
      await server.close();
    }
    console.log(`Results: ${out.file}\nAgent transcripts: ${traceDir}`);
  });

program
  .command('report')
  .description('Aggregate all results into results/summary.json and site/index.html')
  .action(() => {
    const { summaryFile, htmlFile } = buildReport();
    console.log(`Wrote ${summaryFile}\nWrote ${htmlFile}`);
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
