import { placeById } from './data';
import type { Place, ZoneId } from './types';

/** §6: ~150 THB/person/day on BTS+MRT; ~250 when the day includes a zone the
 * train doesn't reach. */
export const TRAIN_UNREACHABLE: ReadonlySet<ZoneId> = new Set([
  'oldcity',
  'thonburi',
  'outer',
  'daytrip_east',
  'daytrip_west',
]);

/** Midpoint of the priceTHB band; null when there's no priced data (we don't
 * invent entry fees). Mookrathai's MYR prices never count. */
export const placeCost = (p: Place): number | null =>
  p.priceTHB ? Math.round((p.priceTHB[0] + p.priceTHB[1]) / 2) : null;

export interface DayCost {
  food: number;
  transit: number;
  total: number;
  /** Slotted places with no priced data — shown so the number reads honest. */
  unpriced: number;
}

export function dayCost(ids: string[]): DayCost {
  let food = 0;
  let unpriced = 0;
  let offTrain = false;
  const resolved = ids.map((id) => placeById.get(id)).filter((p): p is Place => p != null);
  for (const p of resolved) {
    const c = placeCost(p);
    if (c == null) unpriced++;
    else food += c;
    if (TRAIN_UNREACHABLE.has(p.zone)) offTrain = true;
  }
  const transit = resolved.length === 0 ? 0 : offTrain ? 250 : 150;
  return { food, transit, total: food + transit, unpriced };
}
