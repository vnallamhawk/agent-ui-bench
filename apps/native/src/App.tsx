import { useEffect, useState } from 'react';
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
      <header className="site-header">
        <a className="brand" href="#/book">
          Northside Studio
        </a>
        <nav aria-label="Main">
          <a href="#/book" aria-current={route === '#/book' ? 'page' : undefined}>
            Book an appointment
          </a>
          <a href="#/shop" aria-current={route === '#/shop' ? 'page' : undefined}>
            Shop
          </a>
        </nav>
        <p className="cart" aria-live="polite">
          Cart ({cart.length})
        </p>
      </header>
      <main>{route === '#/shop' ? <ShopPage onAdd={addToCart} /> : <BookingPage />}</main>
    </>
  );
}
