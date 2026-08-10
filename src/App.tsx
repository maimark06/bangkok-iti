// Temporary shell: proves the data layer end-to-end. Replaced by the real
// tabbed UI starting with the Places tab (build step 3).
import { groupedByZone, HOTEL, META, placesWithoutCoords } from './lib/data';

export default function App() {
  return (
    <main className="mx-auto max-w-md p-4 font-sans text-gray-900">
      <h1 className="text-xl font-bold">Bangkok · 14–17 Aug 2026</h1>
      <p className="mt-1 text-sm text-gray-600">
        Base: {HOTEL.name} — {HOTEL.nearestTransit}
      </p>
      <p className="mt-2 text-sm">
        {META.capturedCount} places captured ({META.claimedTotal} saved, {META.missingEntries} never
        loaded) · {placesWithoutCoords.length} without a trustworthy location
      </p>
      <ul className="mt-4 space-y-1">
        {groupedByZone.map(({ zone, places }) => (
          <li key={zone.id} className="flex items-baseline gap-2 text-sm">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: zone.color }} />
            <span className="font-medium">{zone.name}</span>
            <span className="text-gray-500">
              {places.length} · {zone.fromHotelMin != null ? `${zone.fromHotelMin} min` : 'no location'}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-xs text-gray-400">Data layer only — the real UI is the next step.</p>
    </main>
  );
}
