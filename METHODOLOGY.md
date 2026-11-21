# Methodology

This document describes exactly what agent-ui-bench measures, so results can be reproduced, compared and criticized.

## Design principles

1. **Only the component library varies.** Every variant renders the same screens, labels, copy, data (`packages/fixtures`) and filtering logic. Visible text is kept identical across variants wherever the library allows.
2. **Ground truth comes from app state, not the agent.** Each app publishes its state on `window.__bench` (booking, cart, shop filters). That object isn't in the DOM or the accessibility tree, so agents can't see or edit it. A task passes only if the final state matches.
3. **Every task is proven solvable.** A hand-written Playwright "oracle" solves each task on each variant before any agent results are reported. If the oracle fails, the task is broken, not the agent.
4. **The agent is a fixed instrument.** The reference agent is intentionally simple and documented (below). It isn't tuned per library. The goal is to measure UIs, not to build the best agent.
5. **Determinism.** Fixed "today" (2026-12-01), fixed viewport (1280×900), locale `en-US`, timezone `America/Los_Angeles`, and no network calls from the apps.

## Reference agent

- **Observation:** Playwright's AI-mode aria snapshot (`page.ariaSnapshot({ mode: 'ai' })`), the same accessibility-tree representation Playwright MCP gives models, with element refs like `[ref=e12]`. Snapshots over 24,000 characters are truncated.
- **Actions:** `click(ref)`, `type(ref, text)` (replace field text), `select_option(ref, values)` (native selects), `press_key(key, ref?)`, `done(success, summary)`.
- **Loop:** each action returns the new snapshot. Only the latest snapshot is kept in the model's context; older ones are replaced with a short note, while the agent's full action history is kept. This mirrors how most browser agents work, and stops token use growing quadratically with task length. The run ends when the agent calls `done` or hits the task's step limit. Temperature is 0.
- **Models:** any AI SDK provider model via `provider:model-id`. Results always record the exact model id.

Other agents (Playwright MCP clients, Stagehand, browser-use, computer-use agents that work from screenshots) are planned as separate adapters. They'll be reported separately, because they see the page differently.

## Metrics

- **Success rate** per (model, library), with a 95% Wilson score interval. Use at least 3 repeats per task. Publishable comparisons should use 5 or more.
- **False done rate:** runs where `done(success=true)` was called but the state check failed.
- **Steps, tokens, duration** per run.
- **Per-task and per-component breakdowns** use the `components` tags on each task.

## Accessibility measurements

- **axe-core** with tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`, run on each page's initial state and on every hidden state the oracle opens (menus, listboxes, calendars, dialogs).
- **Scans wait for animations to finish.** In early runs, MUI's fading menus and dialogs produced inconsistent "serious" color-contrast violations, because axe sampled semi-transparent text mid-transition. Re-running the same state gave 0 or 23 violations depending on timing. Every scan now waits until `document.getAnimations()` reports nothing running.
- **Keyboard walker** (`packages/harness/src/a11y.ts`) presses Tab through each page and reports:
  - *trap:* focus stays on one element for 6+ consecutive Tabs, or cycles back to an earlier element before the page is done. The threshold allows composite widgets such as native date inputs, whose month/day/year parts keep focus on one element for a few presses.
  - *unreachable:* a visible, enabled, interactive element that Tab never reaches. Elements with `tabindex="-1"` are excluded as deliberate (roving tabindex, icon buttons duplicated by a keyboard path). An element counts as reached if focus landed inside it or on its container.
  - *no-focus-indicator:* the element's pixels, plus a 6px margin, are identical when focused and unfocused. This catches focus styles drawn by child elements (MUI's focus ripple) that style comparisons miss.
- The walker has its own tests (`packages/harness/test`) against a page with a known div-button, a missing focus ring and a focus trap, and against a clean page.

## Known limitations (v0.1)

- Two variants and seven tasks: enough to exercise the pipeline, not enough for strong conclusions.
- One agent design. Screenshot-based (vision) agents may fail on different patterns.
- Keyboard checks cover Tab order only. Arrow-key behavior inside widgets isn't yet checked against the ARIA Authoring Practices patterns.
- Tasks are outcome-judged. An agent may reach the right state by an unintended path, for example by searching instead of filtering. That's counted as success by design.
- The axe and keyboard results describe these reference apps as built with each library's defaults. Teams can configure most libraries to behave better or worse.

## Reproducing published results

Every result line records the run id, timestamp, model id, variant and task. To reproduce: check out the same git tag, `npm ci`, `npm run build`, then run the same `npm run agent` command with the same model id and repeats.
