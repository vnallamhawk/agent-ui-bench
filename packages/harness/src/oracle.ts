import type { Locator, Page } from 'playwright';

/**
 * Oracle solvers: hand-written Playwright scripts that complete each task on
 * each variant. They prove every task is solvable on every variant (so agent
 * failures are the agent's or the UI's, not a broken task), and they drive the
 * UI into its hidden states (open menus, calendars, dialogs) so the
 * accessibility scanner can check those states too.
 */
export type Checkpoint = (state: string) => Promise<void>;
export type Solver = (page: Page, checkpoint: Checkpoint) => Promise<void>;

// ---------- native HTML ----------

const nativeCard = (page: Page, name: string): Locator =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });

async function nativeBook(
  page: Page,
  cp: Checkpoint,
  b: { service: string; date: string; time: string; name: string; email: string; notes?: string; reminders?: boolean },
) {
  await page.getByLabel('Service').selectOption(b.service);
  await page.getByLabel('Date').fill(b.date);
  await page.getByLabel('Time').selectOption(b.time);
  await page.getByLabel('Full name').fill(b.name);
  await page.getByLabel('Email', { exact: true }).fill(b.email);
  if (b.notes) await page.getByLabel('Notes for your stylist').fill(b.notes);
  if (b.reminders) await page.getByLabel('Send me reminder emails').check();
  await page.getByRole('button', { name: 'Review booking' }).click();
  await cp('review-dialog-open');
  await page.getByRole('button', { name: 'Confirm booking' }).click();
}

const native: Record<string, Solver> = {
  'book-basic': (p, cp) =>
    nativeBook(p, cp, { service: 'haircut', date: '2026-12-15', time: '3:00 PM', name: 'Jane Doe', email: 'jane.doe@example.com' }),
  'book-full': (p, cp) =>
    nativeBook(p, cp, {
      service: 'hair-coloring',
      date: '2027-01-08',
      time: '10:30 AM',
      name: 'Sam Lee',
      email: 'sam.lee@example.com',
      notes: 'Allergic to ammonia',
      reminders: true,
    }),
  'shop-audio-under-100': async (p) => {
    await p.getByLabel('Audio').check();
    await p.getByLabel('Maximum price').fill('100');
    await p.getByLabel('Sort by').selectOption('price-desc');
    await nativeCard(p, 'Wireless Earbuds').getByRole('button', { name: 'Add to cart' }).click();
  },
  'shop-top-rated-kitchen': async (p) => {
    await p.getByLabel('Kitchen').check();
    await p.getByLabel('Sort by').selectOption('rating');
    await nativeCard(p, 'Chef Knife').getByRole('button', { name: 'Add to cart' }).click();
  },
  'shop-find-headlamp': async (p, cp) => {
    await p.getByRole('button', { name: 'Page 3' }).click();
    await cp('page-3');
    await nativeCard(p, 'Headlamp').getByRole('button', { name: 'Add to cart' }).click();
  },
  'shop-two-cheapest': async (p) => {
    await p.getByLabel('Sort by').selectOption('price-asc');
    await p.getByLabel('Outdoors').check();
    await nativeCard(p, 'Headlamp').getByRole('button', { name: 'Add to cart' }).click();
    await p.getByLabel('Outdoors').uncheck();
    await p.getByLabel('Home').check();
    await nativeCard(p, 'Scented Candle Trio').getByRole('button', { name: 'Add to cart' }).click();
  },
  'shop-slider-50': async (p) => {
    await p.getByLabel('Maximum price').fill('50');
    await p.getByLabel('Sort by').selectOption('rating');
    await nativeCard(p, 'Insulated Water Bottle').getByRole('button', { name: 'Add to cart' }).click();
  },
};

// ---------- MUI ----------

const muiCard = (page: Page, name: string): Locator =>
  page.locator('.MuiCard-root').filter({ has: page.getByRole('heading', { name, exact: true }) });

async function muiPickOption(page: Page, comboName: string, option: string | RegExp, cp?: Checkpoint, state?: string) {
  await page.getByRole('combobox', { name: comboName }).click();
  if (cp && state) await cp(state);
  await page.getByRole('option', { name: option }).click();
}

async function muiPickDate(page: Page, cp: Checkpoint, monthLabel: string, day: string) {
  await page.getByRole('button', { name: /choose date/i }).click();
  await cp('date-picker-open');
  const dialog = page.getByRole('dialog');
  for (let i = 0; i < 24 && !(await dialog.getByText(monthLabel, { exact: true }).isVisible()); i++) {
    await dialog.getByRole('button', { name: /next month/i }).click();
  }
  await dialog.getByRole('gridcell', { name: day, exact: true }).click();
}

async function muiSetSlider(page: Page, value: number) {
  const slider = page.getByRole('slider');
  await slider.focus();
  await page.keyboard.press('Home');
  for (let v = 0; v < value; v += 10) await page.keyboard.press('ArrowRight');
}

async function muiBook(
  page: Page,
  cp: Checkpoint,
  b: { service: RegExp; month: string; day: string; time: string; name: string; email: string; notes?: string; reminders?: boolean },
) {
  await muiPickOption(page, 'Service', b.service, cp, 'service-menu-open');
  await muiPickDate(page, cp, b.month, b.day);
  await page.getByRole('combobox', { name: 'Time' }).fill(b.time);
  await cp('time-autocomplete-open');
  await page.getByRole('option', { name: b.time, exact: true }).click();
  await page.getByLabel('Full name').fill(b.name);
  await page.getByLabel('Email', { exact: true }).fill(b.email);
  if (b.notes) await page.getByLabel('Notes for your stylist').fill(b.notes);
  if (b.reminders) await page.getByLabel('Send me reminder emails').check();
  await page.getByRole('button', { name: 'Review booking' }).click();
  await cp('review-dialog-open');
  await page.getByRole('button', { name: 'Confirm booking' }).click();
}

const mui: Record<string, Solver> = {
  'book-basic': (p, cp) =>
    muiBook(p, cp, { service: /^Haircut/, month: 'December 2026', day: '15', time: '3:00 PM', name: 'Jane Doe', email: 'jane.doe@example.com' }),
  'book-full': (p, cp) =>
    muiBook(p, cp, {
      service: /^Hair coloring/,
      month: 'January 2027',
      day: '8',
      time: '10:30 AM',
      name: 'Sam Lee',
      email: 'sam.lee@example.com',
      notes: 'Allergic to ammonia',
      reminders: true,
    }),
  'shop-audio-under-100': async (p, cp) => {
    await muiPickOption(p, 'Category', 'Audio', cp, 'category-autocomplete-open');
    await p.keyboard.press('Escape');
    await muiSetSlider(p, 100);
    await muiPickOption(p, 'Sort by', 'Price: high to low', cp, 'sort-menu-open');
    await muiCard(p, 'Wireless Earbuds').getByRole('button', { name: 'Add to cart' }).click();
  },
  'shop-top-rated-kitchen': async (p) => {
    await muiPickOption(p, 'Category', 'Kitchen');
    await p.keyboard.press('Escape');
    await muiPickOption(p, 'Sort by', 'Highest rated');
    await muiCard(p, 'Chef Knife').getByRole('button', { name: 'Add to cart' }).click();
  },
  'shop-find-headlamp': async (p, cp) => {
    await p.getByRole('button', { name: 'Go to page 3' }).click();
    await cp('page-3');
    await muiCard(p, 'Headlamp').getByRole('button', { name: 'Add to cart' }).click();
  },
  'shop-two-cheapest': async (p) => {
    await muiPickOption(p, 'Sort by', 'Price: low to high');
    await muiPickOption(p, 'Category', 'Outdoors');
    await p.keyboard.press('Escape');
    await muiCard(p, 'Headlamp').getByRole('button', { name: 'Add to cart' }).click();
    await muiPickOption(p, 'Category', 'Home');
    await p.keyboard.press('Escape');
    await muiCard(p, 'Scented Candle Trio').getByRole('button', { name: 'Add to cart' }).click();
  },
  'shop-slider-50': async (p) => {
    await muiSetSlider(p, 50);
    await muiPickOption(p, 'Sort by', 'Highest rated');
    await muiCard(p, 'Insulated Water Bottle').getByRole('button', { name: 'Add to cart' }).click();
  },
};

export const ORACLES: Record<string, Record<string, Solver>> = { native, mui };
