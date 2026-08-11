import { useEffect, useState } from 'react';
import { alternativeOf, placeById, zoneById } from '../lib/data';
import AddPlaceForm from './AddPlaceForm';
import { minutesLabel, priceText } from '../lib/format';
import { estimatedDurationMin } from '../lib/data';
import { DAY_META, DAY_ORDER, SEED, addToDay, removeFromDay } from '../lib/itinerary';
import { isCustomPlaceId, removeCustomPlace, toggleDone, toggleHide, toggleStar } from '../lib/storage';
import { mapFocusBus } from '../state/bus';
import { useDone, useItinerary, useShortlist } from '../state/hooks';
import { useUI } from '../state/ui';

export default function PlaceSheet({ isDesktop }: { isDesktop: boolean }) {
  const { sheetId, openSheet, closeSheet } = useUI();
  const shortlist = useShortlist();
  const done = useDone();
  const plan = useItinerary() ?? SEED;
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setEditing(false);
    setConfirmDelete(false);
  }, [sheetId]);

  useEffect(() => {
    if (!sheetId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSheet();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetId, closeSheet]);

  const place = sheetId ? placeById.get(sheetId) : undefined;
  if (!place) return null;

  const currentDay = DAY_ORDER.find((d) => plan.days[d].includes(place.id));
  const custom = isCustomPlaceId(place.id);

  const zone = zoneById.get(place.zone);
  const alt = alternativeOf(place);
  const starred = shortlist.starred.includes(place.id);
  const hidden = shortlist.hidden.includes(place.id);
  const isDone = done.includes(place.id);
  const price = priceText(place);
  const needsCheck = !!place.verify && !place.hoursVerified;
  const mapsQuery = encodeURIComponent(`${place.name}, Bangkok`);

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-tight">
            {place.name}
            {place.michelin && (
              <span className="ml-1.5 align-middle text-sm font-semibold text-red-600" title="Michelin">
                ✱ michelin
              </span>
            )}
            {custom && (
              <span className="ml-1.5 align-middle rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500">
                added
              </span>
            )}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-sm text-gray-600">
            {zone && (
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: zone.color }} />
                {zone.name}
              </span>
            )}
            {zone?.fromHotelMin != null && zone.fromHotelMin > 0 && <span>{zone.fromHotelMin} min from hotel</span>}
          </p>
        </div>
        <button
          type="button"
          aria-label="close"
          onClick={closeSheet}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500"
        >
          ✕
        </button>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-gray-700">
        {place.rating != null && (
          <span>
            ★ {place.rating.toFixed(1)}
            {place.reviews != null && <span className="text-gray-400"> · {place.reviews.toLocaleString()} reviews</span>}
          </span>
        )}
        {place.cuisine && <span>{place.cuisine}</span>}
        {price && <span>{price}</span>}
        <span className="text-gray-500">~{minutesLabel(estimatedDurationMin(place))}</span>
      </div>

      {place.note && (
        <blockquote className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-[14px] leading-snug text-gray-800">
          {place.note}
        </blockquote>
      )}

      {needsCheck && (
        <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] leading-snug text-amber-900">
          <span className="font-semibold">Check before relying on this:</span> {place.verify}
        </div>
      )}

      {place.geoApprox && (
        <p className="mt-2 text-xs text-gray-500">
          ≈ Pin is approximate — venue or street level, not the exact shopfront.
        </p>
      )}
      {place.lat == null &&
        (custom ? (
          <p className="mt-2 text-xs text-gray-500">
            No pin — added by hand, so it won't show on the map.
          </p>
        ) : (
          <p className="mt-2 text-xs font-medium text-amber-700">
            No trustworthy location — this place can't be shown on the map.
          </p>
        ))}

      {alt && (
        <button
          type="button"
          onClick={() => openSheet(alt.id)}
          className="mt-3 block w-full rounded-lg bg-violet-50 px-3 py-2 text-left text-[13px] leading-snug text-violet-800"
        >
          <span className="font-semibold">⇄ Pick one:</span> same dish as <span className="underline">{alt.name}</span> — don't
          burn two meals on it.
        </button>
      )}

      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Put it in a day</p>
        <div className="mt-1.5 flex gap-1.5">
          {DAY_ORDER.map((d) => {
            const active = currentDay === d;
            // Sunday is showing a day trip — its normal list is swapped out.
            const blocked = d === 'sun' && plan.sundayDayTrip != null;
            return (
              <button
                key={d}
                type="button"
                disabled={blocked}
                aria-pressed={active}
                title={blocked ? 'Sunday is set to a day trip' : undefined}
                onClick={() => {
                  if (active) {
                    removeFromDay(d, place.id);
                    return;
                  }
                  if (currentDay) removeFromDay(currentDay, place.id);
                  addToDay(d, place.id);
                }}
                className={`h-11 flex-1 rounded-lg text-sm font-bold disabled:opacity-30 ${
                  active ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700'
                }`}
              >
                {DAY_META[d].label.split(' ')[0]}
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-[11px] text-gray-500">
          {currentDay
            ? `In ${DAY_META[currentDay].label} — tap it again to take it out.`
            : 'Not slotted anywhere yet.'}
        </p>
      </div>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => toggleStar(place.id)}
          className={`h-11 flex-1 rounded-lg text-[15px] font-semibold ${
            starred ? 'bg-amber-400 text-amber-950' : 'bg-gray-100 text-gray-700'
          }`}
        >
          {starred ? '★ Starred' : '☆ Star'}
        </button>
        <button
          type="button"
          onClick={() => toggleHide(place.id)}
          className={`h-11 flex-1 rounded-lg text-[15px] font-semibold ${
            hidden ? 'bg-gray-700 text-white' : 'bg-gray-100 text-gray-700'
          }`}
        >
          {hidden ? 'Hidden' : '✕ Hide'}
        </button>
        <button
          type="button"
          onClick={() => toggleDone(place.id)}
          className={`h-11 w-11 rounded-lg text-lg font-semibold ${
            isDone ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-500'
          }`}
          aria-label="been here"
          title="been here"
        >
          ✓
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between text-sm">
        {place.lat != null ? (
          <button
            type="button"
            className="text-gray-600 underline underline-offset-2"
            onClick={() => mapFocusBus.emit(place.id)}
          >
            Show on map
          </button>
        ) : (
          <span />
        )}
        <a
          className="text-gray-600 underline underline-offset-2"
          href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open in Google Maps ↗
        </a>
      </div>

      {custom && (
        <div className="mt-3 flex gap-2 border-t border-gray-100 pt-3">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="h-10 flex-1 rounded-lg bg-gray-100 text-sm font-semibold text-gray-700"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => {
              if (confirmDelete) {
                closeSheet();
                removeCustomPlace(place.id);
              } else setConfirmDelete(true);
            }}
            className={`h-10 flex-1 rounded-lg text-sm font-semibold ${
              confirmDelete ? 'bg-red-600 text-white' : 'bg-gray-100 text-red-600'
            }`}
          >
            {confirmDelete ? 'Delete for good?' : 'Delete'}
          </button>
        </div>
      )}
    </>
  );

  if (editing) return <AddPlaceForm editing={place} onClose={() => setEditing(false)} />;

  if (isDesktop) {
    return (
      <div
        role="dialog"
        aria-label={place.name}
        className="absolute bottom-4 left-[436px] z-[1200] max-h-[70vh] w-96 overflow-y-auto overscroll-contain rounded-xl border border-gray-200 bg-white p-4 shadow-xl"
      >
        {body}
      </div>
    );
  }

  return (
    <>
      <div className="fixed inset-0 z-[1150] bg-black/30" onClick={closeSheet} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={place.name}
        className="fixed inset-x-0 bottom-0 z-[1200] max-h-[80dvh] overflow-y-auto overscroll-contain rounded-t-2xl bg-white p-4 shadow-2xl"
        style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
      >
        {body}
      </div>
    </>
  );
}
