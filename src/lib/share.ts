// Share links carry hand-added places (and optionally the plan) between the
// four phones with no backend. The payload lives in the URL *hash*, so it is
// never sent to the server and never lands in a deploy log.
//
// Nothing here trusts its input: a link is an untrusted string that arrived
// from a chat app, so parseShare validates every field before any of it is
// allowed near storage.

import { zoneById } from './data';
import { DAY_ORDER } from './itinerary';
import { isCustomPlaceId } from './storage';
import type { DayId, ItineraryState, Place, PlaceType } from './types';

const VERSION = 1;
export const MAX_URL_LENGTH = 2000;
const MAX_PLACES = 60;
const MAX_TEXT = 300;
const TYPES: PlaceType[] = ['eat', 'visit', 'both'];

/** Compact wire shape — short keys, only the fields a hand-added place has. */
interface WirePlace {
  i: string;
  n: string;
  z: string;
  t: string;
  o?: string;
  d?: number;
}

interface WirePayload {
  v: number;
  from?: string;
  p: WirePlace[];
  plan?: { days: Record<string, string[]>; sundayDayTrip: string | null };
}

export interface SharePayload {
  from?: string;
  places: Place[];
  plan?: ItineraryState;
}

// --- base64url over UTF-8 --------------------------------------------------

const toBase64Url = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const fromBase64Url = (s: string) => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

// --- encode ----------------------------------------------------------------

export function encodeShare(payload: SharePayload): string {
  const wire: WirePayload = {
    v: VERSION,
    p: payload.places.map((p) => ({
      i: p.id,
      n: p.name,
      z: p.zone,
      t: p.type,
      ...(p.note ? { o: p.note } : {}),
      ...(p.durationMin ? { d: p.durationMin } : {}),
    })),
  };
  if (payload.from?.trim()) wire.from = payload.from.trim().slice(0, 40);
  if (payload.plan) wire.plan = { days: payload.plan.days, sundayDayTrip: payload.plan.sundayDayTrip };
  return toBase64Url(JSON.stringify(wire));
}

export const shareUrl = (payload: SharePayload, origin = location.origin): string =>
  `${origin}/#s=${encodeShare(payload)}`;

// --- decode ----------------------------------------------------------------

const str = (v: unknown, max = MAX_TEXT): string | null =>
  typeof v === 'string' && v.length > 0 && v.length <= max ? v : null;

/**
 * Returns the payload, or null if anything about the link is wrong. Never
 * throws and never returns a half-parsed result — a bad link is simply refused.
 */
export function parseShare(raw: string): SharePayload | null {
  let wire: unknown;
  try {
    wire = JSON.parse(fromBase64Url(raw));
  } catch {
    return null;
  }
  if (typeof wire !== 'object' || wire === null) return null;
  const w = wire as Partial<WirePayload>;
  if (w.v !== VERSION || !Array.isArray(w.p) || w.p.length > MAX_PLACES) return null;

  const places: Place[] = [];
  for (const item of w.p) {
    if (typeof item !== 'object' || item === null) return null;
    const id = str(item.i, 80);
    const name = str(item.n, 120);
    const zone = str(item.z, 40);
    const type = str(item.t, 10);
    // Only hand-added places travel; an imported id would collide with data
    // the recipient already has and must never be overwritten from a URL.
    if (!id || !name || !zone || !type) return null;
    if (!isCustomPlaceId(id)) return null;
    if (!zoneById.has(zone as Place['zone'])) return null;
    if (!TYPES.includes(type as PlaceType)) return null;

    const note = item.o === undefined ? undefined : str(item.o);
    if (item.o !== undefined && note === null) return null;
    const duration =
      item.d === undefined
        ? undefined
        : typeof item.d === 'number' && Number.isFinite(item.d) && item.d > 0 && item.d <= 1440
          ? Math.round(item.d)
          : null;
    if (duration === null) return null;

    places.push({
      id,
      name,
      zone: zone as Place['zone'],
      type: type as PlaceType,
      ...(note ? { note } : {}),
      ...(duration ? { durationMin: duration } : {}),
    });
  }

  const payload: SharePayload = { places };
  const from = w.from === undefined ? undefined : str(w.from, 40);
  if (from) payload.from = from;

  if (w.plan !== undefined) {
    const plan = parsePlan(w.plan);
    if (!plan) return null;
    payload.plan = plan;
  }
  return payload;
}

function parsePlan(raw: unknown): ItineraryState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as { days?: unknown; sundayDayTrip?: unknown };
  if (typeof p.days !== 'object' || p.days === null) return null;
  const source = p.days as Record<string, unknown>;
  const days = {} as ItineraryState['days'];
  for (const day of DAY_ORDER) {
    const list = source[day];
    if (!Array.isArray(list) || list.length > 40) return null;
    if (!list.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 80)) return null;
    days[day as DayId] = list as string[];
  }
  const trip = p.sundayDayTrip;
  if (trip !== null && trip !== 'daytrip_east' && trip !== 'daytrip_west') return null;
  return { days, sundayDayTrip: trip };
}

/** Reads and clears `#s=` so a refresh doesn't re-prompt. */
export function takeShareFromUrl(): SharePayload | null {
  const match = /[#&]s=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (!match) return null;
  const payload = parseShare(match[1]);
  history.replaceState(null, '', location.pathname + location.search);
  return payload;
}
