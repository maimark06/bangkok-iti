import { beforeEach, describe, expect, it } from 'vitest';
import { getAllPlaces, groupByZone, placeById, places } from './data';
import { encodeShare, parseShare } from './share';
import {
  addCustomPlace,
  customPlacesStore,
  doneStore,
  itineraryStore,
  isCustomPlaceId,
  mergeCustomPlaces,
  newCustomPlaceId,
  removeCustomPlace,
  shortlistStore,
  toggleDone,
  toggleStar,
} from './storage';
import { SEED } from './itinerary';
import type { Place } from './types';

const make = (over: Partial<Place> = {}): Place => ({
  id: newCustomPlaceId(),
  name: 'Pa Nee Kung Chae Nam Pla',
  type: 'eat',
  zone: 'chinatown',
  note: 'mì xào thai nhgma ngon',
  ...over,
});

beforeEach(() => {
  customPlacesStore.set([]);
  shortlistStore.set({ starred: [], hidden: [] });
  doneStore.set([]);
  itineraryStore.set(null);
});

describe('hand-added places', () => {
  it('joins the live list and lookup without touching the imported set', () => {
    const p = make();
    addCustomPlace(p);
    expect(getAllPlaces()).toHaveLength(places.length + 1);
    expect(placeById.get(p.id)?.name).toBe(p.name);
    expect(places).toHaveLength(91); // imported set is untouched
  });

  it('lands in the zone group that was chosen', () => {
    const p = make({ zone: 'chinatown' });
    addCustomPlace(p);
    const chinatown = groupByZone(getAllPlaces()).find((g) => g.zone.id === 'chinatown');
    expect(chinatown?.places.map((x) => x.id)).toContain(p.id);
  });

  it('mints ids that can never collide with an imported one', () => {
    const ids = new Set(places.map((p) => p.id));
    for (let i = 0; i < 200; i++) {
      const id = newCustomPlaceId();
      expect(isCustomPlaceId(id)).toBe(true);
      expect(ids.has(id)).toBe(false);
    }
  });

  it('deleting purges the id from stars, done ticks and every day', () => {
    const p = make();
    addCustomPlace(p);
    toggleStar(p.id);
    toggleDone(p.id);
    itineraryStore.set({ ...SEED, days: { ...SEED.days, sat: [...SEED.days.sat, p.id] } });

    removeCustomPlace(p.id);

    expect(getAllPlaces().some((x) => x.id === p.id)).toBe(false);
    expect(placeById.has(p.id)).toBe(false);
    expect(shortlistStore.get().starred).not.toContain(p.id);
    expect(doneStore.get()).not.toContain(p.id);
    expect(itineraryStore.get()!.days.sat).not.toContain(p.id);
  });
});

describe('share links', () => {
  it('round-trips every field', () => {
    const p = make({ durationMin: 45, type: 'both' });
    const decoded = parseShare(encodeShare({ from: 'Minh', places: [p] }));
    expect(decoded?.from).toBe('Minh');
    expect(decoded?.places[0]).toEqual({
      id: p.id,
      name: p.name,
      zone: p.zone,
      type: 'both',
      note: p.note,
      durationMin: 45,
    });
  });

  it('carries the plan only when asked', () => {
    const p = make();
    expect(parseShare(encodeShare({ places: [p] }))?.plan).toBeUndefined();
    const withPlan = parseShare(encodeShare({ places: [p], plan: SEED }));
    expect(withPlan?.plan?.days.sat).toEqual(SEED.days.sat);
  });

  it('merging the same link twice adds nothing the second time', () => {
    const p = make();
    const payload = parseShare(encodeShare({ places: [p] }))!;
    expect(mergeCustomPlaces(payload.places)).toBe(1);
    expect(mergeCustomPlaces(payload.places)).toBe(0);
    expect(customPlacesStore.get()).toHaveLength(1);
  });

  it('refuses malformed, hostile and wrong-version payloads', () => {
    const good = make();
    const encode = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

    expect(parseShare('not-base64!!')).toBeNull();
    expect(parseShare(encode({ v: 99, p: [] }))).toBeNull(); // future version
    expect(parseShare(encode({ v: 1 }))).toBeNull(); // no places array
    expect(parseShare(encode({ v: 1, p: [{ i: good.id, n: 'x', z: 'atlantis', t: 'eat' }] }))).toBeNull();
    expect(parseShare(encode({ v: 1, p: [{ i: good.id, n: 'x', z: 'siam', t: 'nap' }] }))).toBeNull();
    // an imported id must never be overwritable from a URL
    expect(parseShare(encode({ v: 1, p: [{ i: 'wat-pho', n: 'Fake', z: 'siam', t: 'eat' }] }))).toBeNull();
    // oversized array
    const many = Array.from({ length: 61 }, () => ({ i: newCustomPlaceId(), n: 'x', z: 'siam', t: 'eat' }));
    expect(parseShare(encode({ v: 1, p: many }))).toBeNull();
    // a bad plan invalidates the whole payload rather than partially applying
    expect(parseShare(encode({ v: 1, p: [], plan: { days: { sat: 'nope' }, sundayDayTrip: null } }))).toBeNull();

    expect(customPlacesStore.get()).toEqual([]); // nothing reached storage
  });

  it('keeps stars out of the link entirely', () => {
    const p = make();
    addCustomPlace(p);
    toggleStar(p.id);
    const encoded = encodeShare({ places: [p] });
    expect(atob(encoded.replace(/-/g, '+').replace(/_/g, '/'))).not.toContain('starred');
  });
});
