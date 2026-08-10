import type { ItineraryState, ShortlistState } from './types';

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
