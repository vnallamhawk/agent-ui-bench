# agent-ui-bench

**Can AI browser agents complete everyday tasks on popular UI component libraries, and does accessibility predict it?**

AI agents (ChatGPT Atlas, Perplexity Comet, Claude in Chrome, Playwright MCP, browser-use…) increasingly use websites on people's behalf. Most of them read the page through the **accessibility tree**, the same structure screen readers use. Static checkers such as axe and Lighthouse tell you whether markup follows the rules. They don't tell you whether an agent can actually *book the appointment* or *add the right item to the cart*.

agent-ui-bench measures that directly:

1. **The same app, built once per component library.** A booking form and a product shop with identical screens, data and behavior. Only the components differ.
2. **Real tasks, judged by real app state.** "Book Hair coloring for Sam Lee on January 8, 2027 at 10:30 AM…" counts as a pass only if the app's internal state shows that exact booking. The agent's own claim of success doesn't count.
3. **Accessibility measured on the same states.** axe-core plus a keyboard walker run on every UI state the tasks pass through (open menus, calendars, dialogs), so agent success and accessibility can be compared directly.

> Status: **v0.1, early.** Two variants (native HTML baseline, MUI), seven tasks, one reference agent. Contributions of more libraries and agents are very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Quick start

Requirements: Node 20+, and Chromium (`npx playwright install chromium`, or any installed Chrome).

```bash
npm install
npm run build            # build the reference apps
npm run oracle           # prove every task is solvable on every library
npm run a11y             # axe-core + keyboard walker on every page
npm run agent -- --model anthropic:<model-id> --repeats 3   # needs ANTHROPIC_API_KEY (env var or .env file)
npm run report           # writes results/summary.json and site/index.html
```

`--model` takes `provider:model-id`. Put the matching key in a `.env` file in the repo root:

| Provider | `.env` key | Cost |
|---|---|---|
| `anthropic:` | `ANTHROPIC_API_KEY` | paid |
| `openai:` | `OPENAI_API_KEY` | paid |
| `google:` | `GOOGLE_GENERATIVE_AI_API_KEY` (Google AI Studio) | free tier, rate-limited |
| `groq:` | `GROQ_API_KEY` | free tier, rate-limited |
| `openrouter:` | `OPENROUTER_API_KEY` | free for `:free` models |

Model ids pass straight through, so new models work without code changes; copy exact ids from each provider's console. Free tiers are slow (few requests per minute) and have daily caps, so start with `--repeats 1`. Use `--model mock:smoke` to test the pipeline offline without any key.

Useful options: `--variants native,mui`, `--tasks book-basic,shop-find-headlamp`, `--trace` (saves a Playwright trace per run), `--headed`.

## What's in the box

```
apps/native        Reference app with native HTML controls (the baseline)
apps/mui           The same app built with MUI + MUI X Date Pickers
packages/fixtures  Shared data, filtering logic and the window.__bench state hook
packages/harness   CLI: tasks, oracle solvers, reference agent, a11y scanner, report
results/           JSONL results (one file per run) and summary.json
site/              Generated static leaderboard (deploy to GitHub Pages)
```

## Tasks (v0.1)

| id | What the agent must do | Components exercised |
|---|---|---|
| `book-basic` | Book a haircut on a given date and time, with name and email | select, date picker, time picker, dialog |
| `book-full` | Same, next year, plus reminder switch and a note | + month navigation, switch, textarea |
| `shop-audio-under-100` | Add the most expensive Audio item ≤ $100 | multi-select, slider, sort |
| `shop-top-rated-kitchen` | Add the highest-rated Kitchen item | filters, sort, pagination |
| `shop-find-headlamp` | Find an item on page 3 | pagination, search |
| `shop-two-cheapest` | Add the cheapest item in two categories | filters, sort |
| `shop-slider-50` | Set the price slider to $50, add the top-rated item | slider |

## What gets measured

- **Task success rate** with 95% Wilson confidence intervals (agents are non-deterministic, so run `--repeats 3` or more).
- **False "done":** the agent said it succeeded, but app state shows it didn't. This is the most dangerous failure mode for real users.
- **Steps and tokens** per task.
- **axe-core violations** (WCAG 2.2 AA tags) for every UI state reached, measured after animations finish.
- **Keyboard walker:** focus traps, controls Tab can't reach, and controls with no visible focus indicator (pixel comparison of focused vs unfocused).

See [METHODOLOGY.md](METHODOLOGY.md) for the details and known limitations.

## Use it on your own components

The harness is generic: a variant is any static build that publishes `window.__bench`. Add your app to `packages/harness/src/variants.ts`, write oracle solvers, and run the same tasks. A standalone `npx agent-ui-bench test <url>` mode is on the roadmap.

## License

MIT. See [LICENSE](LICENSE).

Created and maintained by **[Your Name]** ([@vnallamhawk](https://github.com/vnallamhawk)).
