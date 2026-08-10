import { describe, expect, it } from 'vitest';
import { placeById } from './data';
import {
  DAY_META,
  DAY_ORDER,
  SEED,
  SUNDAY_DAY_TRIPS,
  analyzeDay,
  dayTripOverbooking,
  effectiveDay,
} from './itinerary';

describe('seed itinerary (§7) passes its own rules (§10)', () => {
  it('every seeded id resolves to a real place', () => {
    for (const day of DAY_ORDER) {
      for (const id of SEED.days[day]) {
        expect(placeById.get(id), `${day}: ${id}`).toBeDefined();
      }
    }
    for (const ids of Object.values(SUNDAY_DAY_TRIPS)) {
      for (const id of ids) expect(placeById.get(id), id).toBeDefined();
    }
  });

  it('no day uses more than 2 zones', () => {
    for (const day of DAY_ORDER) {
      const a = analyzeDay(SEED.days[day], DAY_META[day].availableMin);
      expect(a.zones.length, `${day}: ${a.zones.map((z) => z.id).join(',')}`).toBeLessThanOrEqual(2);
      expect(a.zoneWarning, day).toBeNull();
    }
  });

  it('no day overflows its §0 time budget', () => {
    for (const day of DAY_ORDER) {
      const a = analyzeDay(SEED.days[day], DAY_META[day].availableMin);
      expect(a.overflowMin, `${day}: ${a.durationMin}min planned`).toBe(0);
    }
  });

  it('at most one day-trip day, in both sunday variants', () => {
    expect(dayTripOverbooking(SEED)).toBeNull();
    for (const mode of ['daytrip_east', 'daytrip_west'] as const) {
      const s = { ...SEED, sundayDayTrip: mode };
      expect(dayTripOverbooking(s)).toBeNull();
      const a = analyzeDay(effectiveDay(s, 'sun'), DAY_META.sun.availableMin);
      expect(a.lockZone?.id).toBe(mode);
      expect(a.lockViolators).toEqual([]);
      expect(a.overflowMin).toBe(0);
    }
  });

  it('day-trip zones lock a day and flag violators', () => {
    const a = analyzeDay(['ancient-city', 'wat-pho'], 780);
    expect(a.lockZone?.id).toBe('daytrip_east');
    expect(a.lockViolators.map((p) => p.id)).toEqual(['wat-pho']);
  });

  it('a third zone triggers the transit warning', () => {
    const a = analyzeDay(['wat-pho', 'yaowarat', 'siam-paragon'], 780);
    expect(a.zoneWarning).toMatch(/3 zones/);
  });
});
