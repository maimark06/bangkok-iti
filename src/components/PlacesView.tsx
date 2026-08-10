import { useMemo, useState } from 'react';
import { groupedByZone, META, sortWithStars } from '../lib/data';
import type { Place, Zone } from '../lib/types';
import { useDone, useShortlist } from '../state/hooks';
import { PlaceRow } from './PlaceRow';

function matchesSearch(p: Place, q: string): boolean {
  if (!q) return true;
  const hay = `${p.name} ${p.note ?? ''} ${p.cuisine ?? ''}`.toLowerCase();
  return hay.includes(q.toLowerCase());
}

function ZoneHeader({ zone, count }: { zone: Zone; count: number }) {
  return (
    <div className="sticky top-0 z-10 flex items-baseline gap-2 border-y border-gray-200 bg-gray-100/95 px-4 py-1.5 backdrop-blur">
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
  const [query, setQuery] = useState('');
  const starredSet = useMemo(() => new Set(shortlist.starred), [shortlist.starred]);
  const hiddenSet = useMemo(() => new Set(shortlist.hidden), [shortlist.hidden]);
  const doneSet = useMemo(() => new Set(done), [done]);

  const groups = useMemo(
    () =>
      groupedByZone
        .map(({ zone, places }) => ({
          zone,
          places: sortWithStars(
            places.filter((p) => !hiddenSet.has(p.id) && matchesSearch(p, query)),
            starredSet
          ),
        }))
        .filter((g) => g.places.length > 0),
    [query, starredSet, hiddenSet]
  );

  return (
    <div className="pb-4">
      <div className="sticky top-0 z-20 border-b border-gray-200 bg-gray-50 px-4 py-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name or note…"
          className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-[15px] outline-none focus:border-gray-500"
        />
      </div>

      {groups.map(({ zone, places }) => (
        <section key={zone.id}>
          {zone.id === 'unknown' ? (
            <div className="sticky top-0 z-10 border-y border-amber-300 bg-amber-50 px-4 py-2">
              <h2 className="text-sm font-semibold text-amber-900">⚠ Needs location check ({places.length})</h2>
              <p className="text-xs leading-snug text-amber-800">
                No usable pin in the saved list — these can't go on the map or into a day until someone
                finds where they actually are.
              </p>
            </div>
          ) : (
            <ZoneHeader zone={zone} count={places.length} />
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
        {META.capturedCount} of {META.claimedTotal} saved places captured — {META.missingEntries} food
        entries never loaded from the Google list. Paste their names into places.json to complete the set.
      </p>
    </div>
  );
}
