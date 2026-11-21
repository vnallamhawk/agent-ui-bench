import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORIES,
  DEFAULT_FILTERS,
  PAGE_SIZE,
  PRICE_MAX,
  SORT_OPTIONS,
  applyFilters,
  benchUpdate,
  type Category,
  type ShopFilters,
  type SortKey,
} from '@agent-ui-bench/fixtures';

export function ShopPage({ onAdd }: { onAdd: (id: string) => void }) {
  const [filters, setFilters] = useState<ShopFilters>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);

  const results = useMemo(() => applyFilters(filters), [filters]);
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const visible = results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => benchUpdate({ shop: filters }), [filters]);

  const update = (patch: Partial<ShopFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };

  const toggleCategory = (c: Category, on: boolean) =>
    update({ categories: on ? [...filters.categories, c] : filters.categories.filter((x) => x !== c) });

  return (
    <section aria-labelledby="shop-heading">
      <h1 id="shop-heading">Shop</h1>

      <div className="filters">
        <div className="field">
          <label htmlFor="search">Search products</label>
          <input id="search" type="search" value={filters.query} onChange={(e) => update({ query: e.target.value })} />
        </div>

        <fieldset>
          <legend>Category</legend>
          {CATEGORIES.map((c) => (
            <div className="checkbox" key={c}>
              <input
                id={`cat-${c}`}
                type="checkbox"
                checked={filters.categories.includes(c)}
                onChange={(e) => toggleCategory(c, e.target.checked)}
              />
              <label htmlFor={`cat-${c}`}>{c}</label>
            </div>
          ))}
        </fieldset>

        <div className="field">
          <label htmlFor="max-price">Maximum price</label>
          <input
            id="max-price"
            type="range"
            min={0}
            max={PRICE_MAX}
            step={10}
            value={filters.maxPrice}
            aria-valuetext={`$${filters.maxPrice}`}
            onChange={(e) => update({ maxPrice: Number(e.target.value) })}
          />
          <output htmlFor="max-price">${filters.maxPrice}</output>
        </div>

        <div className="field">
          <label htmlFor="sort">Sort by</label>
          <select id="sort" value={filters.sort} onChange={(e) => update({ sort: e.target.value as SortKey })}>
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p aria-live="polite">
        Showing {visible.length} of {results.length} products
      </p>

      <ul className="products">
        {visible.map((p) => (
          <li key={p.id}>
            <article className="card">
              <h2>{p.name}</h2>
              <p>
                {p.category} · ${p.price} · Rated {p.rating.toFixed(1)} of 5
              </p>
              <button type="button" onClick={() => onAdd(p.id)}>
                Add to cart
              </button>
            </article>
          </li>
        ))}
      </ul>

      {pageCount > 1 && (
        <nav aria-label="Pagination" className="pagination">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              aria-current={n === page ? 'page' : undefined}
              aria-label={`Page ${n}`}
              onClick={() => setPage(n)}
            >
              {n}
            </button>
          ))}
          <button type="button" disabled={page === pageCount} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
