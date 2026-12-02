import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './variants.ts';

export const RESULTS_DIR = process.env.AUB_RESULTS_DIR ?? path.join(REPO_ROOT, 'results');

export interface TaskResult {
  type: 'task';
  runId: string;
  timestamp: string;
  variant: string;
  agent: string;
  model: string;
  taskId: string;
  repeat: number;
  pass: boolean;
  reason: string;
  /** What the agent said when it stopped (null if it never called done). */
  claimedSuccess: boolean | null;
  steps: number;
  /** Browser actions performed (absent in results from before v0.1.1). */
  actions?: number;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  error?: string;
}

export interface AxeViolation {
  id: string;
  impact: string | null;
  help: string;
  helpUrl: string;
  nodes: number;
  targets: string[];
}

export interface AxeResult {
  type: 'axe';
  runId: string;
  timestamp: string;
  variant: string;
  /** Which UI state was scanned, e.g. "book:date-picker-open". */
  state: string;
  violations: AxeViolation[];
}

export interface KeyboardIssue {
  kind: 'trap' | 'no-focus-indicator' | 'unreachable';
  element: string;
  detail: string;
}

export interface KeyboardResult {
  type: 'keyboard';
  runId: string;
  timestamp: string;
  variant: string;
  route: string;
  tabStops: number;
  issues: KeyboardIssue[];
}

export type ResultRecord = TaskResult | AxeResult | KeyboardResult;

export function newRunId(kind: string): string {
  return `${kind}-${new Date().toISOString().replace(/[:.]/g, '-')}`;
}

export class ResultWriter {
  readonly file: string;
  constructor(runId: string) {
    fs.mkdirSync(RESULTS_DIR, { recursive: true });
    this.file = path.join(RESULTS_DIR, `${runId}.jsonl`);
  }
  write(rec: ResultRecord): void {
    fs.appendFileSync(this.file, JSON.stringify(rec) + '\n');
  }
}

export function readAllResults(dir = RESULTS_DIR): ResultRecord[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.jsonl'))
    .flatMap((f) =>
      fs
        .readFileSync(path.join(dir, f), 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as ResultRecord),
    );
}
