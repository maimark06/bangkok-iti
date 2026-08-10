export type PlaceType = 'eat' | 'visit' | 'both';
export type Priority = 'A' | 'B' | 'C';

export type ZoneId =
  | 'sukhumvit'
  | 'siam'
  | 'banthatthong'
  | 'chinatown'
  | 'oldcity'
  | 'silom'
  | 'riverside'
  | 'ratchada'
  | 'chatuchak'
  | 'thonburi'
  | 'daytrip_east'
  | 'daytrip_west'
  | 'outer'
  | 'unknown';

/** Zones that consume a whole day: slotting one locks the day to it (§4). */
export type DayTripZoneId = 'daytrip_east' | 'daytrip_west' | 'outer';

export interface Zone {
  id: ZoneId;
  name: string;
  isBase: boolean;
  transit: string;
  /** Minutes from the hotel; null for zone "unknown". */
  fromHotelMin: number | null;
  color: string;
}

export interface Place {
  id: string;
  name: string;
  type: PlaceType;
  zone: ZoneId;
  rating?: number;
  reviews?: number;
  /** The group's own note, Vietnamese kept verbatim — never translate or clean. */
  note?: string;
  priority?: Priority;
  durationMin?: number;
  priceTHB?: [number, number];
  /** Only Mookrathai — its pin is in Malaysia, prices in MYR (§2c). */
  priceMYR?: [number, number];
  cuisine?: string;
  michelin?: boolean;
  /** Known risk (hours, wrong pin, missing location) — amber dot in the UI. */
  verify?: string;
  /** Same dish elsewhere — render as a "pick one" pair (§4 Places). */
  alternativeTo?: string;
  lat?: number;
  lng?: number;
  /** Coordinates are venue/road-level, not the exact shopfront. */
  geoApprox?: boolean;
  /**
   * Only present on places with a `verify` field. Stays false until a human
   * confirms the hours in places.json — the amber dot never clears on its own.
   */
  hoursVerified?: boolean;
}

export interface Hotel {
  name: string;
  address: string;
  zone: ZoneId;
  nearestTransit: string;
  lat: number;
  lng: number;
}

export type DayId = 'fri' | 'sat' | 'sun' | 'mon';

/** The personal shortlist — per-device, per-browser, never synced (§5). */
export interface ShortlistState {
  starred: string[];
  hidden: string[];
}

export interface ItineraryState {
  days: Record<DayId, string[]>;
  /** Sunday swap toggle (§7): null = Siam plan, otherwise the day-trip zone. */
  sundayDayTrip: 'daytrip_east' | 'daytrip_west' | null;
}
