import { useEffect, useMemo, useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import Select from '@mui/material/Select';
import Slider from '@mui/material/Slider';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import {
  CATEGORIES,
  DEFAULT_FILTERS,
  PAGE_SIZE,
  PRICE_MAX,
  SORT_OPTIONS,
  applyFilters,
  benchUpdate,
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

  return (
    <section aria-labelledby="shop-heading">
      <Typography variant="h4" component="h1" id="shop-heading" gutterBottom>
        Shop
      </Typography>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 2, alignItems: 'start' }}>
        <TextField
          id="search"
          label="Search products"
          type="search"
          value={filters.query}
          onChange={(e) => update({ query: e.target.value })}
        />

        <Autocomplete
          multiple
          id="category"
          options={CATEGORIES}
          value={filters.categories}
          onChange={(_, v) => update({ categories: v })}
          renderInput={(params) => <TextField {...params} label="Category" />}
        />

        <Box>
          <Typography id="max-price-label" gutterBottom>
            Maximum price: ${filters.maxPrice}
          </Typography>
          <Slider
            aria-labelledby="max-price-label"
            min={0}
            max={PRICE_MAX}
            step={10}
            value={filters.maxPrice}
            valueLabelDisplay="auto"
            getAriaValueText={(v) => `$${v}`}
            onChange={(_, v) => update({ maxPrice: v as number })}
          />
        </Box>

        <FormControl fullWidth>
          <InputLabel id="sort-label">Sort by</InputLabel>
          <Select
            labelId="sort-label"
            id="sort"
            label="Sort by"
            value={filters.sort}
            onChange={(e) => update({ sort: e.target.value as SortKey })}
          >
            {SORT_OPTIONS.map((o) => (
              <MenuItem key={o.value} value={o.value}>
                {o.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      <Typography sx={{ my: 2 }} aria-live="polite">
        Showing {visible.length} of {results.length} products
      </Typography>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 2 }}>
        {visible.map((p) => (
          <Card key={p.id} variant="outlined">
            <CardContent>
              <Typography variant="h6" component="h2">
                {p.name}
              </Typography>
              <Typography color="text.secondary">
                {p.category} · ${p.price} · Rated {p.rating.toFixed(1)} of 5
              </Typography>
            </CardContent>
            <CardActions>
              <Button size="small" variant="contained" onClick={() => onAdd(p.id)}>
                Add to cart
              </Button>
            </CardActions>
          </Card>
        ))}
      </Box>

      {pageCount > 1 && (
        <Pagination sx={{ mt: 3 }} count={pageCount} page={page} onChange={(_, n) => setPage(n)} />
      )}
    </section>
  );
}
