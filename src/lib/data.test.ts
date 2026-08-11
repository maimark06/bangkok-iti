import { describe, expect, it } from 'vitest';
import { alternativePairs, groupByZone, placeById, places, validateData, zones } from './data';
import { EMPTY_SHORTLIST, withHideToggled, withStarToggled } from './storage';

describe('places.json integrity', () => {
  it('passes validateData (unique ids, known zones, whole coordinates)', () => {
    expect(validateData()).toEqual([]);
  });

  it('every alternativeTo resolves to a real place id, in both directions', () => {
    for (const p of places.filter((p) => p.alternativeTo)) {
      const alt = placeById.get(p.alternativeTo!);
      expect(alt, `${p.id} -> ${p.alternativeTo} must exist`).toBeDefined();
      expect(alt!.alternativeTo, `${alt!.id} must point back at ${p.id}`).toBe(p.id);
    }
  });

  it('contains the four pairs named in the spec', () => {
    const key = (a: string, b: string) => [a, b].sort().join('~');
    const got = new Set(alternativePairs.map(([a, b]) => key(a.id, b.id)));
    for (const [a, b] of [
      ['nai-ek-roll', 'guay-jub-ouan'],
      ['lek-seafood', 'tk-seafood'],
      ['zeed-station', 'phed-mark'],
      ['ginger-farm-silom', 'i-love-thai-food'],
    ]) {
      expect(got.has(key(a, b)), `missing pair ${a} ~ ${b}`).toBe(true);
    }
  });

  it('zone groups are ordered by travel time from the hotel', () => {
    const mins = groupByZone(places).map((g) => g.zone.fromHotelMin ?? Infinity);
    expect(mins).toEqual([...mins].sort((a, b) => a - b));
  });

  it('every place with a verify flag has hoursVerified false until confirmed', () => {
    for (const p of places.filter((p) => p.verify)) {
      expect(p.hoursVerified, p.id).toBe(false);
    }
  });

  it('zones referenced by places all exist', () => {
    const ids = new Set(zones.map((z) => z.id));
    for (const p of places) expect(ids.has(p.zone), `${p.id}: ${p.zone}`).toBe(true);
  });
});

describe('shortlist reducers', () => {
  it('star and hide are mutually exclusive, both toggle off', () => {
    let s = withStarToggled(EMPTY_SHORTLIST, 'wat-pho');
    expect(s).toEqual({ starred: ['wat-pho'], hidden: [] });
    s = withHideToggled(s, 'wat-pho');
    expect(s).toEqual({ starred: [], hidden: ['wat-pho'] });
    s = withStarToggled(s, 'wat-pho');
    expect(s).toEqual({ starred: ['wat-pho'], hidden: [] });
    s = withStarToggled(s, 'wat-pho');
    expect(s).toEqual({ starred: [], hidden: [] });
    s = withHideToggled(s, 'wat-pho');
    s = withHideToggled(s, 'wat-pho');
    expect(s).toEqual({ starred: [], hidden: [] });
  });
});
