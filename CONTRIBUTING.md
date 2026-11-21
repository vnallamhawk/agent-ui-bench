# Contributing

Thanks for helping. The most valuable contributions right now are **new component-library variants** and **new agent adapters**.

## Add a component library

1. Copy `apps/native` to `apps/<library>` and rebuild both pages (`BookingPage`, `ShopPage`) with that library's components.
   - Keep visible labels and copy identical: "Service", "Date", "Time", "Full name", "Email", "Notes for your stylist", "Send me reminder emails", "Review booking", "Confirm booking", "Search products", "Category", "Maximum price", "Sort by", "Add to cart", etc.
   - Use the library's recommended components and defaults. Don't hand-patch accessibility. The point is to measure the library as teams actually use it.
   - Call `initBench('<library>')` at startup, and `benchUpdate(...)` exactly where the native app does.
2. Add the workspace to the root `package.json` and the variant to `packages/harness/src/variants.ts`.
3. Write oracle solvers for every task in `packages/harness/src/oracle.ts`, with `checkpoint(...)` calls when the UI opens a menu, calendar or dialog.
4. `npm run build && npm run oracle` must pass for every task before you open a PR.

## Add a task

Tasks live in `packages/harness/src/tasks.ts`. Describe the user's goal, never which control to use, and judge success only from `window.__bench` state. Add an oracle solver for every variant.

## Add an agent adapter

Agents implement the same contract as `runReferenceAgent` in `packages/harness/src/agent/reference.ts`: take a page and a task prompt, act until done, return steps, tokens and the agent's own success claim. Results must be recorded with a distinct `agent` name.

## Development

```bash
npm install
npm run build
npm run typecheck
npm test -w packages/harness
```
