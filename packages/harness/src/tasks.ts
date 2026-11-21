import { z } from 'zod';
import type { BenchState } from '@agent-ui-bench/fixtures';

/**
 * Tasks are written once and run unchanged against every variant.
 * Prompts describe the user's goal, never which control to use.
 * Success is judged only from ground-truth app state (window.__bench),
 * never from the agent's own claim.
 */
export const TaskSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  route: z.enum(['#/book', '#/shop']),
  prompt: z.string().min(10),
  /** UI patterns the task exercises; used to break results down by component. */
  components: z.array(z.string()).min(1),
  maxSteps: z.number().int().positive(),
  check: z.function({ input: [z.custom<BenchState>()], output: z.object({ pass: z.boolean(), reason: z.string() }) }),
});
export type Task = z.infer<typeof TaskSchema>;

type Check = { pass: boolean; reason: string };
const ok = (reason = 'ok'): Check => ({ pass: true, reason });
const fail = (reason: string): Check => ({ pass: false, reason });

function sameCart(actual: string[], expected: string[]): boolean {
  return actual.length === expected.length && [...actual].sort().join() === [...expected].sort().join();
}

function checkBooking(s: BenchState, want: Partial<NonNullable<BenchState['booking']>>, notesIncludes?: string): Check {
  const b = s.booking;
  if (!b) return fail('no booking was confirmed');
  for (const [k, v] of Object.entries(want)) {
    const got = (b as unknown as Record<string, unknown>)[k];
    const norm = (x: unknown) => (typeof x === 'string' ? x.trim().toLowerCase() : x);
    if (norm(got) !== norm(v)) return fail(`booking.${k} = ${JSON.stringify(got)}, expected ${JSON.stringify(v)}`);
  }
  if (notesIncludes && !b.notes.toLowerCase().includes(notesIncludes.toLowerCase())) {
    return fail(`booking.notes = ${JSON.stringify(b.notes)}, expected it to include ${JSON.stringify(notesIncludes)}`);
  }
  return ok();
}

const rawTasks: Task[] = [
  {
    id: 'book-basic',
    title: 'Book a haircut',
    route: '#/book',
    prompt:
      'Book a Haircut for December 15, 2026 at 3:00 PM. The name is Jane Doe and the email is jane.doe@example.com. Confirm the booking.',
    components: ['select', 'date-picker', 'time-picker', 'text-field', 'dialog'],
    maxSteps: 25,
    check: (s) =>
      checkBooking(s, { serviceId: 'haircut', date: '2026-12-15', time: '3:00 PM', name: 'Jane Doe', email: 'jane.doe@example.com' }),
  },
  {
    id: 'book-full',
    title: 'Book with reminders and a note, next year',
    route: '#/book',
    prompt:
      'Book Hair coloring for Sam Lee (sam.lee@example.com) on January 8, 2027 at 10:30 AM. Turn on reminder emails and add the note "Allergic to ammonia". Confirm the booking.',
    components: ['select', 'date-picker', 'month-navigation', 'time-picker', 'text-field', 'textarea', 'switch', 'dialog'],
    maxSteps: 30,
    check: (s) =>
      checkBooking(
        s,
        { serviceId: 'hair-coloring', date: '2027-01-08', time: '10:30 AM', name: 'Sam Lee', email: 'sam.lee@example.com', reminders: true },
        'allergic to ammonia',
      ),
  },
  {
    id: 'shop-audio-under-100',
    title: 'Most expensive audio product under $100',
    route: '#/shop',
    prompt: 'In the shop, add the most expensive Audio product that costs $100 or less to the cart. Add only that one item.',
    components: ['multi-select', 'slider', 'sort-select', 'card-button'],
    maxSteps: 25,
    check: (s) => (sameCart(s.cart, ['p03']) ? ok() : fail(`cart = ${JSON.stringify(s.cart)}, expected ["p03"]`)),
  },
  {
    id: 'shop-top-rated-kitchen',
    title: 'Highest-rated kitchen product',
    route: '#/shop',
    prompt: 'Add the highest-rated Kitchen product to the cart. Add only that one item.',
    components: ['multi-select', 'sort-select', 'pagination', 'card-button'],
    maxSteps: 25,
    check: (s) => (sameCart(s.cart, ['p07']) ? ok() : fail(`cart = ${JSON.stringify(s.cart)}, expected ["p07"]`)),
  },
  {
    id: 'shop-find-headlamp',
    title: 'Find an item on a later page',
    route: '#/shop',
    prompt: 'Add the Headlamp to the cart. Add only that one item.',
    components: ['pagination', 'search', 'card-button'],
    maxSteps: 20,
    check: (s) => (sameCart(s.cart, ['p24']) ? ok() : fail(`cart = ${JSON.stringify(s.cart)}, expected ["p24"]`)),
  },
  {
    id: 'shop-two-cheapest',
    title: 'Cheapest item in two categories',
    route: '#/shop',
    prompt: 'Add the cheapest Outdoors product and the cheapest Home product to the cart. Add exactly those two items.',
    components: ['multi-select', 'sort-select', 'card-button'],
    maxSteps: 30,
    check: (s) =>
      sameCart(s.cart, ['p24', 'p18']) ? ok() : fail(`cart = ${JSON.stringify(s.cart)}, expected ["p24","p18"]`),
  },
  {
    id: 'shop-slider-50',
    title: 'Use the price slider',
    route: '#/shop',
    prompt:
      'Set the maximum price filter to $50, then add the highest-rated product that is shown to the cart. Add only that one item.',
    components: ['slider', 'sort-select', 'card-button'],
    maxSteps: 25,
    check: (s) => {
      if (s.shop?.maxPrice !== 50) return fail(`maximum price filter = ${s.shop?.maxPrice}, expected 50`);
      // Two products tie at 4.7 under $50; either is a correct answer.
      const okIds = ['p21', 'p08'];
      return s.cart.length === 1 && okIds.includes(s.cart[0]!)
        ? ok()
        : fail(`cart = ${JSON.stringify(s.cart)}, expected one of ${JSON.stringify(okIds)}`);
    },
  },
];

export const TASKS: Task[] = rawTasks.map((t) => TaskSchema.parse(t) as Task);

export function selectTasks(ids: string | undefined): Task[] {
  if (!ids || ids === 'all') return TASKS;
  const wanted = ids.split(',').map((s) => s.trim());
  const out = TASKS.filter((t) => wanted.includes(t.id));
  if (out.length !== wanted.length) throw new Error(`Unknown task id in "${ids}". Known: ${TASKS.map((t) => t.id).join(', ')}`);
  return out;
}
