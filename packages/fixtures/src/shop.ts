import { PRODUCTS, PRICE_MAX, type Category, type Product } from './data.ts';

export type SortKey = 'relevance' | 'price-asc' | 'price-desc' | 'rating';

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Highest rated' },
];

export interface ShopFilters {
  query: string;
  categories: Category[];
  maxPrice: number;
  sort: SortKey;
}

export const DEFAULT_FILTERS: ShopFilters = {
  query: '',
  categories: [],
  maxPrice: PRICE_MAX,
  sort: 'relevance',
};

/** Pure filtering/sorting shared by every variant so results are identical. */
export function applyFilters(f: ShopFilters, products: Product[] = PRODUCTS): Product[] {
  const q = f.query.trim().toLowerCase();
  const out = products.filter(
    (p) =>
      (q === '' || p.name.toLowerCase().includes(q)) &&
      (f.categories.length === 0 || f.categories.includes(p.category)) &&
      p.price <= f.maxPrice,
  );
  switch (f.sort) {
    case 'price-asc':
      return [...out].sort((a, b) => a.price - b.price);
    case 'price-desc':
      return [...out].sort((a, b) => b.price - a.price);
    case 'rating':
      return [...out].sort((a, b) => b.rating - a.rating || a.price - b.price);
    default:
      return out;
  }
}
