import type { Place } from './types';

/** ฿ / ฿฿ / ฿฿฿ / ฿฿฿฿ from the upper end of the priceTHB band. */
export function priceBand(p: Place): string | null {
  if (p.priceMYR) return 'MYR!'; // Mookrathai — wrong-country pin, priced in MYR
  if (!p.priceTHB) return null;
  const max = p.priceTHB[1];
  if (max <= 200) return '฿';
  if (max <= 500) return '฿฿';
  if (max <= 1200) return '฿฿฿';
  return '฿฿฿฿';
}

export function priceText(p: Place): string | null {
  if (p.priceMYR) return `RM ${p.priceMYR[0]}–${p.priceMYR[1]} (MYR — wrong-country pin)`;
  if (!p.priceTHB) return null;
  const [lo, hi] = p.priceTHB;
  return lo === hi ? `~฿${hi} pp` : `฿${lo}–${hi} pp`;
}

export function compactReviews(n?: number): string | null {
  if (n == null) return null;
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}

export const minutesLabel = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}` : `${min}m`;
