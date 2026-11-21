import { useEffect, useState } from 'react';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import { benchUpdate } from '@agent-ui-bench/fixtures';
import { BookingPage } from './BookingPage.tsx';
import { ShopPage } from './ShopPage.tsx';

function useHashRoute(): string {
  const [route, setRoute] = useState(() => window.location.hash || '#/book');
  useEffect(() => {
    const onHash = () => setRoute(window.location.hash || '#/book');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

export function App() {
  const route = useHashRoute();
  const [cart, setCart] = useState<string[]>([]);

  const addToCart = (id: string) => {
    setCart((prev) => {
      const next = [...prev, id];
      benchUpdate({ cart: next });
      return next;
    });
  };

  return (
    <>
      <AppBar position="static">
        <Toolbar sx={{ gap: 2 }}>
          <Typography variant="h6" component="a" href="#/book" sx={{ color: 'inherit', textDecoration: 'none' }}>
            Northside Studio
          </Typography>
          <Box component="nav" aria-label="Main" sx={{ display: 'flex', gap: 1 }}>
            <Button color="inherit" href="#/book" aria-current={route === '#/book' ? 'page' : undefined}>
              Book an appointment
            </Button>
            <Button color="inherit" href="#/shop" aria-current={route === '#/shop' ? 'page' : undefined}>
              Shop
            </Button>
          </Box>
          <Box sx={{ ml: 'auto' }} aria-live="polite">
            <Badge badgeContent={cart.length} color="secondary" showZero>
              <Typography>Cart</Typography>
            </Badge>
          </Box>
        </Toolbar>
      </AppBar>
      <Container component="main" sx={{ py: 3 }}>
        {route === '#/shop' ? <ShopPage onAdd={addToCart} /> : <BookingPage />}
      </Container>
    </>
  );
}
