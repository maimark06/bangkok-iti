import raw from '../../places.json';
import { customPlacesStore } from './storage';
import type { Hotel, Place, Priority, Zone, ZoneId } from './types';

interface RawData {
  _meta: {
    trip: string;
    party: number;
    base: Hotel;
    sourceLists: {
      visit: { name: string; total: number; captured: number };
      eat: { name: string; total: number; captured: number; missing?: number };
    };
    note: string;
  };
  zones: Zone[];
  places: Place[];
}

const data = raw as unknown as RawData;

export const HOTEL: Hotel = data._meta.base;
export const TRIP = data._meta.trip;
export const PARTY = data._meta.party;

/**
 * Honest counts: the source lists claim 98 saved (35 + 63), 3 never loaded,
 * and the captured file actually holds `places.length` records. The UI shows
 * real numbers, not the claim.
 */
export const META = {
  claimedTotal: data._meta.sourceLists.visit.total + data._meta.sourceLists.eat.total,
  missingEntries: data._meta.sourceLists.eat.missing ?? 0,
  capturedCount: data.places.length,
  captureNote: data._meta.note,
};

/** ~70 min average per the spec's time-budget math, when no duration is set. */
export const DEFAULT_DURATION_MIN = 70;
export const estimatedDurationMin = (p: Place) => p.durationMin ?? DEFAULT_DURATION_MIN;

/**
 * The imported set: 91 places from the two Google Maps lists. Kept separate
 * from anything added by hand so the integrity checks below, and the tests
 * that depend on them, keep asserting things about the *shipped* data.
 */
export const places: Place[] = data.places.map((p) =>
  p.verify ? { ...p, hoursVerified: p.hoursVerified ?? false } : p
);

/**
 * Live lookup over imported *and* hand-added places. Deliberately one Map
 * instance refilled in place: every `placeById.get(...)` call site runs inside
 * a function at render or event time, so they all pick up additions for free.
 */
export const placeById = new Map<string, Place>();

let allPlaces: Place[] = places;

/** Imported + added, newest additions last. Stable identity between changes. */
export const getAllPlaces = (): Place[] => allPlaces;

const placeListeners = new Set<() => void>();

function rebuildPlaces(): void {
  const custom = customPlacesStore.get();
  allPlaces = custom.length ? [...places, ...custom] : places;
  placeById.clear();
  for (const p of allPlaces) placeById.set(p.id, p);
}

rebuildPlaces();

// Rebuild *then* notify: a subscriber reading a snapshot mid-update would
// otherwise see the old array. Owning the fan-out here makes that ordering
// explicit rather than a function of who subscribed first.
customPlacesStore.subscribe(() => {
  rebuildPlaces();
  for (const l of placeListeners) l();
});

export function subscribePlaces(listener: () => void): () => void {
  placeListeners.add(listener);
  return () => {
    placeListeners.delete(listener);
  };
}

/** All zones, ordered by travel time from the hotel; "unknown" sorts last. */
export const zones: Zone[] = [...data.zones].sort(
  (a, b) => (a.fromHotelMin ?? Infinity) - (b.fromHotelMin ?? Infinity)
);
export const zoneById = new Map(zones.map((z) => [z.id, z]));

export const DAY_TRIP_ZONES: ReadonlySet<ZoneId> = new Set(['daytrip_east', 'daytrip_west', 'outer']);

export interface ZoneGroup {
  zone: Zone;
  places: Place[];
}

/** Non-empty zones in hotel-distance order — the Places tab's spine. */
export function groupByZone(list: Place[]): ZoneGroup[] {
  return zones
    .map((zone) => ({ zone, places: list.filter((p) => p.zone === zone.id) }))
    .filter((g) => g.places.length > 0);
}

const PRIORITY_RANK: Record<Priority, number> = { A: 0, B: 1, C: 2 };

/** Within-zone default order: priority, then rating, then name (§4 Places). */
export function comparePlaces(a: Place, b: Place): number {
  const pa = PRIORITY_RANK[a.priority ?? 'C'] - PRIORITY_RANK[b.priority ?? 'C'];
  if (pa !== 0) return pa;
  const ra = (b.rating ?? 0) - (a.rating ?? 0);
  if (ra !== 0) return ra;
  return a.name.localeCompare(b.name);
}

/** Starred float to the top of their zone group, then the default order. */
export function sortWithStars(list: Place[], starred: ReadonlySet<string>): Place[] {
  return [...list].sort((a, b) => {
    const s = Number(starred.has(b.id)) - Number(starred.has(a.id));
    return s !== 0 ? s : comparePlaces(a, b);
  });
}

/** Each `alternativeTo` pair exactly once, for the "pick one" badge. */
export const alternativePairs: [Place, Place][] = places
  .filter((p) => p.alternativeTo && p.id < p.alternativeTo)
  .map((p) => [p, placeById.get(p.alternativeTo!)!] as [Place, Place])
  .filter(([, b]) => b != null);

export const alternativeOf = (p: Place): Place | undefined =>
  p.alternativeTo ? placeById.get(p.alternativeTo) : undefined;

/**
 * Data-integrity check, run in dev and in tests. Returns problems instead of
 * throwing so the UI can choose to surface them.
 */
export function validateData(): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();
  for (const p of places) {
    if (seen.has(p.id)) issues.push(`duplicate id: ${p.id}`);
    seen.add(p.id);
    if (!zoneById.has(p.zone)) issues.push(`${p.id}: unknown zone "${p.zone}"`);
    if (p.alternativeTo) {
      const alt = placeById.get(p.alternativeTo);
      if (!alt) issues.push(`${p.id}: alternativeTo "${p.alternativeTo}" does not exist`);
      else if (alt.alternativeTo !== p.id)
        issues.push(`${p.id} -> ${alt.id} is not symmetric (${alt.id}.alternativeTo = ${alt.alternativeTo})`);
    }
    if ((p.lat == null) !== (p.lng == null)) issues.push(`${p.id}: half a coordinate`);
  }
  return issues;
}

if (import.meta.env?.DEV) {
  for (const issue of validateData()) console.warn(`[places.json] ${issue}`);
}

/** Saved places with no trustworthy location — shown, never hidden (§2c). */
export const placesWithoutCoords = places.filter((p) => p.lat == null);
export const unknownZonePlaces = places.filter((p) => p.zone === 'unknown');
