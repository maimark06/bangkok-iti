import type { DayId, ItineraryState, Place, ShortlistState } from './types';

// One namespace, versioned keys. localStorage is per-device and per-browser —
// nothing here syncs anywhere, by design (§5).
const PREFIX = 'bkk:v1:';

// Memory fallback so the module also works where localStorage is absent
// (tests). The app itself always has it; no degraded mode is advertised.
const memory = new Map<string, string>();
const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(PREFIX + key);
    } catch {
      return memory.get(PREFIX + key) ?? null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(PREFIX + key, value);
    } catch {
      memory.set(PREFIX + key, value);
    }
  },
};

/**
 * Tiny observable store over one localStorage key, shaped for
 * `useSyncExternalStore`: stable snapshot reference between writes.
 */
export interface PersistentStore<T> {
  get(): T;
  set(next: T): void;
  subscribe(listener: () => void): () => void;
}

function createStore<T>(key: string, fallback: T): PersistentStore<T> {
  let value: T = (() => {
    const raw = store.get(key);
    if (raw == null) return fallback;
    try {
      // Merge over the fallback so adding fields later never crashes old state.
      const parsed = JSON.parse(raw) as Partial<T>;
      return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? { ...fallback, ...parsed }
        : (parsed as T);
    } catch {
      return fallback;
    }
  })();

  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      store.set(key, JSON.stringify(next));
      for (const l of listeners) l();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// ---------------------------------------------------------------------------
// Shortlist (§5): star = I want this, hide = not for me. Mutually exclusive.
// ---------------------------------------------------------------------------

export const EMPTY_SHORTLIST: ShortlistState = { starred: [], hidden: [] };

/** Pure reducer — starring un-hides; starring again un-stars. */
export function withStarToggled(s: ShortlistState, id: string): ShortlistState {
  const wasStarred = s.starred.includes(id);
  return {
    starred: wasStarred ? s.starred.filter((x) => x !== id) : [...s.starred, id],
    hidden: s.hidden.filter((x) => x !== id),
  };
}

/** Pure reducer — hiding un-stars; hiding again un-hides. */
export function withHideToggled(s: ShortlistState, id: string): ShortlistState {
  const wasHidden = s.hidden.includes(id);
  return {
    starred: s.starred.filter((x) => x !== id),
    hidden: wasHidden ? s.hidden.filter((x) => x !== id) : [...s.hidden, id],
  };
}

export const shortlistStore = createStore<ShortlistState>('shortlist', EMPTY_SHORTLIST);

export const toggleStar = (id: string) => shortlistStore.set(withStarToggled(shortlistStore.get(), id));
export const toggleHide = (id: string) => shortlistStore.set(withHideToggled(shortlistStore.get(), id));

// ---------------------------------------------------------------------------
// Itinerary (§7): seeded by the planner on first run (null until then).
// ---------------------------------------------------------------------------

export const itineraryStore = createStore<ItineraryState | null>('itinerary', null);

// "Done" ticks — visited places, checked off as the trip happens.
export const doneStore = createStore<string[]>('done', []);

export const toggleDone = (id: string) => {
  const done = doneStore.get();
  doneStore.set(done.includes(id) ? done.filter((x) => x !== id) : [...done, id]);
};

// ---------------------------------------------------------------------------
// Places added by hand. Same shape as the imported ones so every existing
// selector, sort and view treats them identically.
// ---------------------------------------------------------------------------

export const customPlacesStore = createStore<Place[]>('customPlaces', []);

/**
 * The `custom-` prefix can never collide with an imported id, and the UUID
 * means the same place shared between two phones keeps one identity — which
 * is what makes merging a share link idempotent.
 */
export const newCustomPlaceId = (): string =>
  `custom-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)}`;

export const isCustomPlaceId = (id: string): boolean => id.startsWith('custom-');

export function addCustomPlace(place: Place): void {
  customPlacesStore.set([...customPlacesStore.get(), place]);
}

export function updateCustomPlace(place: Place): void {
  customPlacesStore.set(customPlacesStore.get().map((p) => (p.id === place.id ? place : p)));
}

/** Deleting must not leave the id behind in the plan, the stars or the ticks. */
export function removeCustomPlace(id: string): void {
  customPlacesStore.set(customPlacesStore.get().filter((p) => p.id !== id));

  const s = shortlistStore.get();
  if (s.starred.includes(id) || s.hidden.includes(id)) {
    shortlistStore.set({
      starred: s.starred.filter((x) => x !== id),
      hidden: s.hidden.filter((x) => x !== id),
    });
  }

  const done = doneStore.get();
  if (done.includes(id)) doneStore.set(done.filter((x) => x !== id));

  const itinerary = itineraryStore.get();
  if (itinerary) {
    const days = { ...itinerary.days };
    let changed = false;
    for (const day of Object.keys(days) as DayId[]) {
      if (days[day].includes(id)) {
        days[day] = days[day].filter((x) => x !== id);
        changed = true;
      }
    }
    if (changed) itineraryStore.set({ ...itinerary, days });
  }
}

/** Merge shared places, skipping ids already held. Returns how many landed. */
export function mergeCustomPlaces(incoming: Place[]): number {
  const current = customPlacesStore.get();
  const have = new Set(current.map((p) => p.id));
  const fresh = incoming.filter((p) => !have.has(p.id));
  if (fresh.length) customPlacesStore.set([...current, ...fresh]);
  return fresh.length;
}

/** Optional name shown on a share link. Not an identity — nothing depends on it. */
export const shareNameStore = createStore<string>('shareName', '');
