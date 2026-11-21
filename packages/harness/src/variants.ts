import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export interface Variant {
  /** Short id used in results, e.g. "mui". */
  id: string;
  /** Human-readable label for the leaderboard. */
  label: string;
  /** Directory of the built static app. */
  distDir: string;
  /** Library versions under test, recorded with every result. */
  library: string;
}

export const VARIANTS: Variant[] = [
  {
    id: 'native',
    label: 'Native HTML (baseline)',
    distDir: path.join(REPO_ROOT, 'apps/native/dist'),
    library: 'html',
  },
  {
    id: 'mui',
    label: 'MUI (Material UI)',
    distDir: path.join(REPO_ROOT, 'apps/mui/dist'),
    library: '@mui/material + @mui/x-date-pickers',
  },
];

export function selectVariants(ids: string | undefined): Variant[] {
  if (!ids || ids === 'all') return VARIANTS;
  const wanted = ids.split(',').map((s) => s.trim());
  const out = VARIANTS.filter((v) => wanted.includes(v.id));
  const missing = wanted.filter((w) => !out.some((v) => v.id === w));
  if (missing.length) throw new Error(`Unknown variant(s): ${missing.join(', ')}. Known: ${VARIANTS.map((v) => v.id).join(', ')}`);
  return out;
}
