import { useMemo } from 'react';
import { placeById, zoneById } from '../lib/data';
import { DAY_META, DAY_ORDER, getItinerary } from '../lib/itinerary';
import type { SharePayload } from '../lib/share';
import { itineraryStore, mergeCustomPlaces } from '../lib/storage';
import { Sheet } from './Sheet';

export default function ImportSheet({
  payload,
  onDone,
}: {
  payload: SharePayload;
  onDone: (message: string | null) => void;
}) {
  const rows = useMemo(
    () => payload.places.map((p) => ({ place: p, already: placeById.has(p.id) })),
    [payload.places]
  );
  const fresh = rows.filter((r) => !r.already).length;
  const who = payload.from ? `from ${payload.from}` : 'shared with you';

  const planDiff = useMemo(() => {
    if (!payload.plan) return null;
    const mine = getItinerary();
    return DAY_ORDER.map((d) => ({
      day: d,
      mine: mine.days[d].length,
      theirs: payload.plan!.days[d].length,
    }));
  }, [payload.plan]);

  function accept(withPlan: boolean) {
    const added = mergeCustomPlaces(payload.places);
    if (withPlan && payload.plan) itineraryStore.set(payload.plan);
    onDone(
      added === 0
        ? 'Nothing new — you already had those.'
        : `Added ${added} ${added === 1 ? 'place' : 'places'}${withPlan ? ' and the plan' : ''}.`
    );
  }

  return (
    <Sheet label="Places shared with you" onClose={() => onDone(null)}>
      <h2 className="text-lg font-bold">
        {payload.places.length} {payload.places.length === 1 ? 'place' : 'places'} {who}
      </h2>
      <p className="mt-0.5 text-[13px] text-gray-600">
        {fresh === 0
          ? 'You already have all of these.'
          : `${fresh} ${fresh === 1 ? 'is' : 'are'} new to your list. Nothing is added until you say so.`}
      </p>

      <ul className="mt-3 divide-y divide-gray-100 rounded-lg border border-gray-200">
        {rows.map(({ place, already }) => (
          <li key={place.id} className="flex items-baseline gap-2 px-3 py-2">
            <span
              className="h-2 w-2 shrink-0 self-center rounded-full"
              style={{ background: zoneById.get(place.zone)?.color }}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium">{place.name}</span>
              {place.note && <span className="block truncate text-[12px] text-gray-500">{place.note}</span>}
            </span>
            <span className="shrink-0 text-[11px] text-gray-400">
              {already ? 'already have' : zoneById.get(place.zone)?.name.split(' /')[0]}
            </span>
          </li>
        ))}
      </ul>

      {planDiff && (
        <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2">
          <p className="text-[13px] font-semibold text-amber-900">Their plan is attached</p>
          <p className="text-[12px] leading-snug text-amber-800">
            Taking it <span className="font-semibold">replaces all four of your days</span>:
          </p>
          <ul className="mt-1 text-[12px] text-amber-900">
            {planDiff.map(({ day, mine, theirs }) => (
              <li key={day}>
                {DAY_META[day].label}: your {mine} → their {theirs}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => accept(false)}
          className="h-12 flex-1 rounded-xl bg-gray-900 text-[15px] font-bold text-white"
        >
          Add places
        </button>
        {payload.plan && (
          <button
            type="button"
            onClick={() => accept(true)}
            className="h-12 flex-1 rounded-xl bg-amber-400 text-[15px] font-bold text-amber-950"
          >
            Places + plan
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDone(null)}
        className="mt-2 h-11 w-full rounded-xl bg-gray-100 text-[15px] font-semibold text-gray-700"
      >
        Ignore
      </button>
    </Sheet>
  );
}
