import type { ShopFilters } from './shop.ts';

/**
 * The ground-truth app state that task success is judged against.
 * Apps publish it on `window.__bench`; the harness reads it after each run.
 * Agents never see it (it is not in the DOM or accessibility tree).
 */
export interface Booking {
  serviceId: string;
  /** ISO date, e.g. 2026-12-15 */
  date: string;
  /** Slot label, e.g. "3:00 PM" */
  time: string;
  name: string;
  email: string;
  notes: string;
  reminders: boolean;
}

export interface BenchState {
  variant: string;
  booking: Booking | null;
  cart: string[];
  shop: ShopFilters | null;
}

export interface BenchHandle {
  version: 1;
  getState(): BenchState;
}

declare global {
  interface Window {
    __bench?: BenchHandle;
  }
}

let state: BenchState = { variant: 'unknown', booking: null, cart: [], shop: null };

export function initBench(variant: string): void {
  state = { variant, booking: null, cart: [], shop: null };
  window.__bench = {
    version: 1,
    getState: () => JSON.parse(JSON.stringify(state)) as BenchState,
  };
}

export function benchUpdate(patch: Partial<BenchState>): void {
  state = { ...state, ...patch };
}
