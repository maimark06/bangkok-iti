import { DAY_TRIP_ZONES, estimatedDurationMin, placeById, places, zoneById } from './data';
import { itineraryStore } from './storage';
import type { DayId, ItineraryState, Place, Zone } from './types';

export const DAY_ORDER: DayId[] = ['fri', 'sat', 'sun', 'mon'];

export interface DayMeta {
  label: string;
  sub: string;
  availableMin: number;
  hint?: string;
}

/** §0 time budget. */
export const DAY_META: Record<DayId, DayMeta> = {
  fri: {
    label: 'Fri 14',
    sub: '~6h · land 13:00, at hotel ~15:30',
    availableMin: 360,
    hint: 'Swap option: Wattana Panich (Ekkamai) closes ~19:30 and sells out — it’s Terminal 21 or Wattana, not both.',
  },
  sat: { label: 'Sat 15', sub: '~13h · out by 08:00 to beat the heat', availableMin: 780 },
  sun: {
    label: 'Sun 16',
    sub: '~13h',
    availableMin: 780,
    hint: 'Jeh O Chula: join the QueQ app queue before leaving Siam — the walk-up line is brutal.',
  },
  mon: { label: 'Mon 17', sub: '~3h · leave hotel by 11:30', availableMin: 180 },
};

/** §7 seed — geographically coherent; tear it up freely. */
export const SEED: ItineraryState = {
  days: {
    fri: ['terminal-21', 'jodd-fairs'],
    sat: [
      'wat-pho',
      'wat-arun',
      'k-panich',
      'talat-noi',
      'scr-songwat',
      'wanjai-songwat',
      'nai-mong',
      'kuay-jab-mr-joe',
      'ann-guay-tiew',
      'ba-hao-tian-mi',
    ],
    sun: [
      'siam-paragon',
      'siam-square',
      'centralworld',
      'bigc-ratchadamri',
      'go-ang',
      'erawan-shrine',
      'here-duan',
      'baan-kook-kai',
      'chula-50',
      'souri',
    ],
    mon: ['rung-rueang', 'number-one-massage'],
  },
  sundayDayTrip: null,
};

/** §7's one real decision — flipping Sunday swaps the whole day. */
export const SUNDAY_DAY_TRIPS: Record<'daytrip_east' | 'daytrip_west', string[]> = {
  daytrip_east: ['ancient-city', 'erawan-museum'],
  daytrip_west: ['maeklong', 'floating-market'],
};

export const getItinerary = (): ItineraryState => itineraryStore.get() ?? SEED;

/** The list a day actually shows: Sunday may be swapped for a day trip. */
export function effectiveDay(state: ItineraryState, day: DayId): string[] {
  if (day === 'sun' && state.sundayDayTrip) return SUNDAY_DAY_TRIPS[state.sundayDayTrip];
  return state.days[day];
}

export interface DayAnalysis {
  places: Place[];
  /** Distinct real zones (unknown excluded), in first-visit order. */
  zones: Zone[];
  /** Transitions between consecutive stops in different zones. */
  hops: number;
  /** §4: max 2 zones per day; a third turns the card amber. */
  zoneWarning: string | null;
  /** A day-trip/outer place locks the whole day to that zone. */
  lockZone: Zone | null;
  lockViolators: Place[];
  durationMin: number;
  overflowMin: number;
  /** Slotted places whose hours are an unverified known risk — amber, not red:
   *  we have no confirmed hours data and refuse to invent any. */
  hourRisks: Place[];
}

export function analyzeDay(ids: string[], availableMin: number): DayAnalysis {
  const dayPlaces = ids.map((id) => placeById.get(id)).filter((p): p is Place => p != null);
  const zoneSeq = dayPlaces.map((p) => p.zone).filter((z) => z !== 'unknown');
  const zoneIds = [...new Set(zoneSeq)];
  const zones = zoneIds.map((z) => zoneById.get(z)!).filter(Boolean);

  let hops = 0;
  for (let i = 1; i < zoneSeq.length; i++) if (zoneSeq[i] !== zoneSeq[i - 1]) hops++;

  const lockZoneId = zoneIds.find((z) => DAY_TRIP_ZONES.has(z)) ?? null;
  const lockZone = lockZoneId ? (zoneById.get(lockZoneId) ?? null) : null;
  const lockViolators = lockZone ? dayPlaces.filter((p) => p.zone !== lockZone.id && p.zone !== 'unknown') : [];

  const durationMin = dayPlaces.reduce((sum, p) => sum + estimatedDurationMin(p), 0);

  return {
    places: dayPlaces,
    zones,
    hops,
    zoneWarning:
      zones.length > 2 ? `${zones.length} zones = ~${(zones.length - 1) * 45} min in transit` : null,
    lockZone,
    lockViolators,
    durationMin,
    overflowMin: Math.max(0, durationMin - availableMin),
    hourRisks: dayPlaces.filter((p) => p.verify && !p.hoursVerified),
  };
}

/** §3: they have room for exactly one day trip. Say it out loud. */
export function dayTripOverbooking(state: ItineraryState): string | null {
  const daysWithTrip = DAY_ORDER.filter((d) =>
    effectiveDay(state, d).some((id) => {
      const p = placeById.get(id);
      return p && DAY_TRIP_ZONES.has(p.zone);
    })
  );
  return daysWithTrip.length > 1
    ? `Day-trip zones on ${daysWithTrip.length} days — there’s room for exactly one. Pick.`
    : null;
}

/** Everything not slotted anywhere — the visible cost of the plan (§7). */
export function notThisTrip(state: ItineraryState, hidden: ReadonlySet<string>): Place[] {
  const slotted = new Set(DAY_ORDER.flatMap((d) => effectiveDay(state, d)));
  // Both sunday variants count as "in the plan" so toggling doesn't thrash the list.
  for (const ids of Object.values(SUNDAY_DAY_TRIPS)) for (const id of ids) slotted.add(id);
  for (const id of state.days.sun) slotted.add(id);
  return places.filter((p) => !slotted.has(p.id) && !hidden.has(p.id));
}

// --- mutations -------------------------------------------------------------

function update(fn: (s: ItineraryState) => ItineraryState) {
  itineraryStore.set(fn(getItinerary()));
}

export const setSundayDayTrip = (mode: ItineraryState['sundayDayTrip']) =>
  update((s) => ({ ...s, sundayDayTrip: mode }));

export const removeFromDay = (day: DayId, id: string) =>
  update((s) => ({ ...s, days: { ...s.days, [day]: s.days[day].filter((x) => x !== id) } }));

export const addToDay = (day: DayId, id: string) =>
  update((s) =>
    s.days[day].includes(id) ? s : { ...s, days: { ...s.days, [day]: [...s.days[day], id] } }
  );

export const moveWithinDay = (day: DayId, from: number, to: number) =>
  update((s) => {
    const list = [...s.days[day]];
    const [x] = list.splice(from, 1);
    list.splice(to, 0, x);
    return { ...s, days: { ...s.days, [day]: list } };
  });

export const moveAcrossDays = (id: string, fromDay: DayId, toDay: DayId, toIndex: number) =>
  update((s) => {
    const from = s.days[fromDay].filter((x) => x !== id);
    const to = [...s.days[toDay]];
    if (!to.includes(id)) to.splice(Math.min(toIndex, to.length), 0, id);
    return { ...s, days: { ...s.days, [fromDay]: from, [toDay]: to } };
  });

/** Plain text for the group chat — humans read it; nothing re-imports it. */
export function itineraryAsText(state: ItineraryState): string {
  const lines = ['Bangkok 14–17 Aug — plan'];
  for (const day of DAY_ORDER) {
    const meta = DAY_META[day];
    const names = effectiveDay(state, day)
      .map((id) => placeById.get(id)?.name)
      .filter(Boolean);
    lines.push(`${meta.label} (${meta.sub.split('·')[0].trim()}): ${names.join(' → ') || '—'}`);
  }
  return lines.join('\n');
}
