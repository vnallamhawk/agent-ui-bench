/**
 * Shared, deterministic fixture data. Every app variant renders exactly this
 * data, so the component library is the only thing that differs between them.
 */

/** The benchmark's fixed "today". Apps must never read the real clock. */
export const TODAY = '2026-12-01';

export interface Service {
  id: string;
  name: string;
  durationMin: number;
  price: number;
}

export const SERVICES: Service[] = [
  { id: 'haircut', name: 'Haircut', durationMin: 30, price: 35 },
  { id: 'beard-trim', name: 'Beard trim', durationMin: 15, price: 15 },
  { id: 'hair-coloring', name: 'Hair coloring', durationMin: 90, price: 120 },
  { id: 'scalp-treatment', name: 'Scalp treatment', durationMin: 45, price: 60 },
];

/** "9:00 AM" … "5:00 PM" in 30-minute steps. */
export const TIME_SLOTS: string[] = (() => {
  const out: string[] = [];
  for (let mins = 9 * 60; mins <= 17 * 60; mins += 30) {
    const h24 = Math.floor(mins / 60);
    const m = mins % 60;
    const suffix = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    out.push(`${h12}:${m.toString().padStart(2, '0')} ${suffix}`);
  }
  return out;
})();

export type Category = 'Audio' | 'Kitchen' | 'Home' | 'Outdoors';
export const CATEGORIES: Category[] = ['Audio', 'Kitchen', 'Home', 'Outdoors'];

export interface Product {
  id: string;
  name: string;
  category: Category;
  price: number;
  rating: number;
}

export const PRODUCTS: Product[] = [
  { id: 'p01', name: 'Studio Headphones', category: 'Audio', price: 149, rating: 4.6 },
  { id: 'p02', name: 'Pocket Bluetooth Speaker', category: 'Audio', price: 39, rating: 4.1 },
  { id: 'p03', name: 'Wireless Earbuds', category: 'Audio', price: 89, rating: 4.4 },
  { id: 'p04', name: 'Vinyl Turntable', category: 'Audio', price: 229, rating: 4.7 },
  { id: 'p05', name: 'Clip-on Microphone', category: 'Audio', price: 24, rating: 3.9 },
  { id: 'p06', name: 'Soundbar Mini', category: 'Audio', price: 119, rating: 4.2 },
  { id: 'p07', name: 'Chef Knife', category: 'Kitchen', price: 79, rating: 4.8 },
  { id: 'p08', name: 'Cast Iron Skillet', category: 'Kitchen', price: 45, rating: 4.7 },
  { id: 'p09', name: 'Pour-over Coffee Set', category: 'Kitchen', price: 52, rating: 4.5 },
  { id: 'p10', name: 'Bamboo Cutting Board', category: 'Kitchen', price: 22, rating: 4.3 },
  { id: 'p11', name: 'Electric Kettle', category: 'Kitchen', price: 64, rating: 4.4 },
  { id: 'p12', name: 'Silicone Spatula Set', category: 'Kitchen', price: 18, rating: 4.0 },
  { id: 'p13', name: 'Brass Desk Lamp', category: 'Home', price: 96, rating: 4.5 },
  { id: 'p14', name: 'Linen Throw Pillow', category: 'Home', price: 34, rating: 4.2 },
  { id: 'p15', name: 'Wall Clock', category: 'Home', price: 41, rating: 3.8 },
  { id: 'p16', name: 'Ceramic Planter', category: 'Home', price: 28, rating: 4.6 },
  { id: 'p17', name: 'Wool Area Rug', category: 'Home', price: 189, rating: 4.4 },
  { id: 'p18', name: 'Scented Candle Trio', category: 'Home', price: 26, rating: 4.1 },
  { id: 'p19', name: 'Camping Lantern', category: 'Outdoors', price: 32, rating: 4.3 },
  { id: 'p20', name: 'Trail Daypack', category: 'Outdoors', price: 74, rating: 4.6 },
  { id: 'p21', name: 'Insulated Water Bottle', category: 'Outdoors', price: 29, rating: 4.7 },
  { id: 'p22', name: 'Folding Camp Chair', category: 'Outdoors', price: 58, rating: 4.0 },
  { id: 'p23', name: 'Two-person Tent', category: 'Outdoors', price: 199, rating: 4.5 },
  { id: 'p24', name: 'Headlamp', category: 'Outdoors', price: 21, rating: 4.2 },
];

export const PRICE_MAX = 300;
export const PAGE_SIZE = 8;
