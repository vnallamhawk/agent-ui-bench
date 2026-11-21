import { chromium, type Browser, type Page } from 'playwright';
import type { BenchState } from '@agent-ui-bench/fixtures';

/**
 * Launch Chromium. Uses Playwright's bundled browser when installed
 * (`npx playwright install chromium`), otherwise falls back to a system
 * Chrome, or to AUB_BROWSER_PATH if set.
 */
export async function launchBrowser(opts: { headed?: boolean } = {}): Promise<Browser> {
  const headless = !opts.headed;
  const custom = process.env.AUB_BROWSER_PATH;
  if (custom) return chromium.launch({ headless, executablePath: custom });
  try {
    return await chromium.launch({ headless });
  } catch (err) {
    try {
      return await chromium.launch({ headless, channel: 'chrome' });
    } catch {
      throw new Error(
        `Could not launch Chromium. Run \`npx playwright install chromium\` or set AUB_BROWSER_PATH.\n${String(err)}`,
      );
    }
  }
}

/** Fixed viewport and locale so every run sees the same layout. */
export const CONTEXT_OPTIONS = {
  viewport: { width: 1280, height: 900 },
  locale: 'en-US',
  timezoneId: 'America/Los_Angeles',
  reducedMotion: 'reduce' as const,
};

export async function openApp(page: Page, baseUrl: string, route: string): Promise<void> {
  await page.goto(`${baseUrl}${route}`);
  await page.waitForFunction(() => Boolean(window.__bench));
}

export async function readState(page: Page): Promise<BenchState> {
  return page.evaluate(() => window.__bench!.getState());
}
