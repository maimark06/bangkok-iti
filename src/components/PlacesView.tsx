import { useEffect, useMemo, useRef, useState } from 'react';
import { copyText } from '../lib/clipboard';
import { groupByZone, META, places, sortWithStars } from '../lib/data';
import type { Place, Zone } from '../lib/types';
import { useAllPlaces, useCustomPlaces, useDone, useShortlist } from '../state/hooks';
import AddPlaceForm from './AddPlaceForm';
import { PlaceRow } from './PlaceRow';

function matchesSearch(p: Place, q: string): boolean {
  if (!q) return true;
  const hay = `${p.name} ${p.note ?? ''} ${p.cuisine ?? ''}`.toLowerCase();
  return hay.includes(q.toLowerCase());
}

type ShortlistFilter = 'all' | 'starred' | 'unrated';

/** Plain text for the group chat: `★ Nai Mong Fry Oyster — Chinatown` (§5). */
function shortlistAsText(all: Place[], starred: ReadonlySet<string>): string {
  const lines: string[] = [];
  for (const { zone, places: zonePlaces } of groupByZone(all)) {
    for (const p of zonePlaces) {
      if (starred.has(p.id)) lines.push(`★ ${p.name} — ${zone.name.split(' /')[0].split(' (')[0]}`);
    }
  }
  return lines.join('\n');
}

function ZoneHeader({ zone, count, stickTop }: { zone: Zone; count: number; stickTop: number }) {
  return (
    // Sticks *below* the filter header — at top:0 it parked behind it, which
    // hid the zone while scrolling and left a seam at the boundary. Opaque,
    // not translucent: a see-through sticky layer over moving rows shimmers.
    <div
      style={{ top: stickTop }}
      className="sticky z-10 flex items-baseline gap-2 border-y border-gray-200 bg-gray-100 px-4 py-1.5"
    >
      <span className="h-2.5 w-2.5 shrink-0 self-center rounded-full" style={{ background: zone.color }} />
      <h2 className="text-sm font-semibold tracking-wide">{zone.name}</h2>
      <span className="text-xs text-gray-500">
        {count}
        {zone.fromHotelMin != null && zone.fromHotelMin > 0 && ` · ${zone.fromHotelMin} min from hotel`}
        {zone.fromHotelMin === 0 && ' · hotel zone'}
      </span>
    </div>
  );
}

export default function PlacesView() {
  const shortlist = useShortlist();
  const done = useDone();
  const allPlaces = useAllPlaces();
  const customPlaces = useCustomPlaces();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ShortlistFilter>('all');
  const [showHidden, setShowHidden] = useState(false);
  const [copied, setCopied] = useState(false);
  const [adding, setAdding] = useState(false);
  // Zone headers stick directly beneath this header, whose height changes with
  // the empty-state banner and wrapping, so it's measured rather than guessed.
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerH, setHeaderH] = useState(0);

  // No dep array on purpose: this view stays mounted behind `display: none`
  // while another tab shows, and a hidden element measures 0. Running after
  // every render catches the one where it becomes visible again.
  useEffect(() => {
    const h = headerRef.current?.offsetHeight;
    if (h) setHeaderH((prev) => (prev === h ? prev : h));
  });

  // Height also changes without a re-render — the empty-state banner going
  // away, or a chip row wrapping at a different width.
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const h = el.offsetHeight;
      if (h) setHeaderH((prev) => (prev === h ? prev : h));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const starredSet = useMemo(() => new Set(shortlist.starred), [shortlist.starred]);
  const hiddenSet = useMemo(() => new Set(shortlist.hidden), [shortlist.hidden]);
  const doneSet = useMemo(() => new Set(done), [done]);

  const starredCount = shortlist.starred.length;
  const hiddenCount = shortlist.hidden.length;
  const leftToSort = allPlaces.length - starredCount - hiddenCount;
  const firstRun = starredCount === 0 && hiddenCount === 0;

  const groups = useMemo(() => {
    const visible = (p: Place) => {
      if (!matchesSearch(p, query)) return false;
      if (filter === 'starred') return starredSet.has(p.id);
      if (filter === 'unrated') return !starredSet.has(p.id) && !hiddenSet.has(p.id);
      return showHidden || !hiddenSet.has(p.id);
    };
    return groupByZone(allPlaces)
      .map(({ zone, places: zonePlaces }) => ({
        zone,
        places: sortWithStars(zonePlaces.filter(visible), starredSet),
      }))
      .filter((g) => g.places.length > 0);
  }, [allPlaces, query, filter, showHidden, starredSet, hiddenSet]);

  const filterChip = (active: boolean) =>
    `h-8 rounded-full px-3 text-xs font-semibold ${active ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 shadow-sm'}`;

  return (
    <div className="pb-4">
      <div ref={headerRef} className="sticky top-0 z-20 space-y-2 border-b border-gray-200 bg-gray-50 px-4 py-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search places by name or note"
          placeholder="Search name or note…"
          className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-[15px] focus:border-gray-500"
        />
        <div className="flex items-center gap-1.5 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          <button type="button" className={filterChip(filter === 'all')} onClick={() => setFilter('all')}>
            All
          </button>
          <button type="button" className={filterChip(filter === 'starred')} onClick={() => setFilter('starred')}>
            ★ Starred
          </button>
          <button type="button" className={filterChip(filter === 'unrated')} onClick={() => setFilter('unrated')}>
            Unrated
          </button>
          <button
            type="button"
            className={`${filterChip(showHidden)} ml-auto shrink-0`}
            onClick={() => setShowHidden(!showHidden)}
          >
            {showHidden ? 'Showing hidden' : 'Show hidden'}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-gray-500">
            ★ {starredCount} · hidden {hiddenCount} ·{' '}
            <span className={leftToSort > 0 ? 'font-semibold text-gray-700' : ''}>{leftToSort} left to sort</span>
          </p>
          <button
            type="button"
            disabled={starredCount === 0}
            onClick={async () => {
              if (await copyText(shortlistAsText(allPlaces, starredSet))) {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }
            }}
            className="shrink-0 rounded-full bg-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700 disabled:opacity-40"
          >
            {copied ? 'Copied ✓' : 'Copy my shortlist'}
          </button>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="h-10 w-full rounded-lg border border-dashed border-gray-400 text-sm font-semibold text-gray-600"
        >
          + Add a place
        </button>
      </div>

      {adding && <AddPlaceForm onClose={() => setAdding(false)} />}

      {firstRun && (
        <div className="mx-4 mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] leading-snug text-amber-900">
          Star what you want, hide what you don’t. This is just for you — it stays on this device and
          isn’t shared with anyone.
        </div>
      )}

      {groups.map(({ zone, places }) => (
        <section key={zone.id}>
          {zone.id === 'unknown' ? (
            <div style={{ top: headerH }} className="sticky z-10 border-y border-amber-300 bg-amber-50 px-4 py-2">
              <h2 className="text-sm font-semibold text-amber-900">⚠ Needs location check ({places.length})</h2>
              <p className="text-xs leading-snug text-amber-800">
                No usable pin in the saved list — these can't go on the map or into a day until someone
                finds where they actually are.
              </p>
            </div>
          ) : (
            <ZoneHeader zone={zone} count={places.length} stickTop={headerH} />
          )}
          <div className="divide-y divide-gray-100">
            {places.map((p) => (
              <PlaceRow
                key={p.id}
                place={p}
                starred={starredSet.has(p.id)}
                hidden={hiddenSet.has(p.id)}
                done={doneSet.has(p.id)}
              />
            ))}
          </div>
        </section>
      ))}

      {groups.length === 0 && (
        <p className="px-4 py-8 text-center text-sm text-gray-500">Nothing matches “{query}”.</p>
      )}

      <p className="px-4 pt-6 text-xs leading-relaxed text-gray-400">
        {META.capturedCount} of {META.claimedTotal} saved places captured from the Google lists —{' '}
        {META.missingEntries} food entries never loaded.
        {customPlaces.length > 0 &&
          ` ${customPlaces.length} added here (${places.length + customPlaces.length} in total).`}
      </p>
    </div>
  );
}
