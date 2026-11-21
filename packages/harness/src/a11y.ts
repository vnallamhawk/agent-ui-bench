import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from 'playwright';
import type { AxeViolation, KeyboardIssue } from './results.ts';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Wait until CSS transitions/animations have finished. Scanning mid-fade
 * produces spurious color-contrast failures (text is semi-transparent while a
 * menu or dialog fades in), which would unfairly penalize animated libraries.
 */
export async function settle(page: Page, timeoutMs = 3000): Promise<void> {
  await page
    .waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), undefined, {
      timeout: timeoutMs,
      polling: 50,
    })
    .catch(() => undefined); // infinite animations (spinners) never finish; scan anyway
  await page.waitForTimeout(100);
}

/** Run axe-core against whatever state the page is currently in, once it has settled. */
export async function scanAxe(page: Page): Promise<AxeViolation[]> {
  await settle(page);
  const res = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return res.violations.map((v) => ({
    id: v.id,
    impact: v.impact ?? null,
    help: v.help,
    helpUrl: v.helpUrl,
    nodes: v.nodes.length,
    targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
  }));
}

interface FocusInfo {
  key: string;
  label: string;
  hasIndicator: boolean;
}

/**
 * Keyboard walker: presses Tab through the page and reports
 *  - traps: focus stops advancing while reachable controls remain,
 *  - no-focus-indicator: the element's pixels (plus a small margin) look the
 *    same focused and unfocused, i.e. there is no visible focus indicator,
 *  - unreachable: visible, enabled interactive elements Tab never reached.
 */
export async function walkKeyboard(page: Page, maxTabs = 80): Promise<{ tabStops: number; issues: KeyboardIssue[] }> {
  // Tag every visible interactive element so we can tell which ones Tab reached.
  const candidates: string[] = await page.evaluate(() => {
    const sel = [
      'a[href]',
      'button',
      'input:not([type=hidden])',
      'select',
      'textarea',
      '[role=button]',
      '[role=link]',
      '[role=combobox]',
      '[role=slider]',
      '[role=switch]',
      '[role=checkbox]',
      '[role=tab]',
      '[role=spinbutton]',
      '[tabindex]:not([tabindex="-1"])',
    ].join(',');
    const out: string[] = [];
    let n = 0;
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const disabled = (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true';
      const hidden = r.width === 0 || r.height === 0 || style.visibility === 'hidden' || style.display === 'none';
      // tabindex=-1 means the author deliberately removed it from the Tab order
      // (e.g. roving-tabindex widgets, MUI's dropdown "Open" icon button).
      const optedOut = el.getAttribute('tabindex') === '-1';
      if (disabled || hidden || optedOut || el.closest('[aria-hidden=true],[inert]')) continue;
      const id = `k${n++}`;
      el.dataset.aubKey = id;
      out.push(id);
    }
    return out;
  });

  await page.locator('body').focus().catch(() => undefined);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  // Pixel baseline of every candidate while nothing is focused. A focus
  // indicator is detected when the focused element's pixels differ from this.
  const clipFor = (key: string) =>
    page.evaluate((k) => {
      const el = document.querySelector<HTMLElement>(`[data-aub-key="${k}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const pad = 6;
      return {
        x: Math.max(0, r.left + window.scrollX - pad),
        y: Math.max(0, r.top + window.scrollY - pad),
        width: r.width + pad * 2,
        height: r.height + pad * 2,
      };
    }, key);
  const baseline = new Map<string, Buffer>();
  for (const k of candidates) {
    const clip = await clipFor(k);
    if (clip) baseline.set(k, await page.screenshot({ clip, fullPage: true, animations: 'disabled', caret: 'hide' }));
  }

  const seen: FocusInfo[] = [];
  const issues: KeyboardIssue[] = [];
  let repeats = 0;

  for (let i = 0; i < maxTabs; i++) {
    await page.keyboard.press('Tab');
    const info: FocusInfo | null = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      // Some widgets focus an inner element; attribute it to the tagged ancestor.
      const tagged = (el.closest('[data-aub-key]') as HTMLElement | null) ?? el;
      const label =
        el.getAttribute('aria-label') ||
        (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent) ||
        el.textContent?.trim().slice(0, 40) ||
        el.getAttribute('placeholder') ||
        el.tagName.toLowerCase();
      return {
        key: tagged.dataset.aubKey ?? `untagged:${el.tagName.toLowerCase()}`,
        label: `${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : ''} "${label.trim()}"`,
        hasIndicator: true,
      };
    });

    if (info && baseline.has(info.key)) {
      await page.waitForTimeout(250); // let focus transitions/ripples render
      const clip = await clipFor(info.key);
      if (clip) {
        const focusedShot = await page.screenshot({ clip, fullPage: true, animations: 'disabled', caret: 'hide' });
        info.hasIndicator = !focusedShot.equals(baseline.get(info.key)!);
      }
    }
    if (!info) break; // focus left the document or wrapped to body: walk complete
    if (seen.length && seen[0]!.key === info.key) break; // wrapped around
    const last = seen[seen.length - 1];
    if (last && last.key === info.key) {
      if (++repeats >= 6) {
        issues.push({ kind: 'trap', element: info.label, detail: 'Tab no longer moves focus away from this element' });
        break;
      }
      continue;
    }
    repeats = 0;
    if (seen.some((s) => s.key === info.key)) {
      // Revisiting earlier elements before reaching the rest of the page = cycle.
      issues.push({ kind: 'trap', element: info.label, detail: 'focus cycles back to an earlier element' });
      break;
    }
    seen.push(info);
    if (!info.hasIndicator) {
      issues.push({ kind: 'no-focus-indicator', element: info.label, detail: 'no pixels change when the element receives keyboard focus' });
    }
  }

  const reachedKeys = seen.map((s) => s.key);
  const reached = new Set(reachedKeys);
  const unreachable: string[] = await page.evaluate(
    ({ keys, reachedKeys }) =>
      keys.map((k) => {
        const el = document.querySelector<HTMLElement>(`[data-aub-key="${k}"]`);
        if (!el) return '';
        // Composite widgets: count as reached if focus landed inside it or on its container.
        const reachedEls = reachedKeys
          .map((r) => document.querySelector<HTMLElement>(`[data-aub-key="${r}"]`))
          .filter((x): x is HTMLElement => Boolean(x));
        if (reachedEls.some((r) => r.contains(el) || el.contains(r))) return '';
        const label = el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 40) || el.tagName.toLowerCase();
        return `${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : ''} "${label}"`;
      }),
    { keys: candidates.filter((k) => !reached.has(k)), reachedKeys },
  );
  for (const u of unreachable.filter(Boolean)) {
    issues.push({ kind: 'unreachable', element: u, detail: 'visible interactive element never received focus via Tab' });
  }

  return { tabStops: seen.length, issues };
}
