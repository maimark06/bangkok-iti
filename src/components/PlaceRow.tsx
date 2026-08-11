import { memo } from 'react';
import { alternativeOf } from '../lib/data';
import { compactReviews, priceBand } from '../lib/format';
import type { Place } from '../lib/types';
import { hoverBus, mapFocusBus } from '../state/bus';
import { isCustomPlaceId, toggleHide, toggleStar } from '../lib/storage';
import { useUI } from '../state/ui';

interface Props {
  place: Place;
  starred: boolean;
  hidden: boolean;
  done: boolean;
}

export const PlaceRow = memo(function PlaceRow({ place, starred, hidden, done }: Props) {
  const { openSheet } = useUI();
  const alt = alternativeOf(place);
  const band = priceBand(place);
  const reviews = compactReviews(place.reviews);
  const needsCheck = !!place.verify && !place.hoursVerified;

  return (
    <div
      data-place-row={place.id}
      className={`flex items-stretch bg-white ${hidden ? 'opacity-50' : ''}`}
      onMouseEnter={() => hoverBus.emit(place.id)}
      onMouseLeave={() => hoverBus.emit(null)}
    >
      <button
        type="button"
        className="min-w-0 flex-1 px-4 py-2.5 text-left active:bg-gray-100"
        onClick={() => {
          openSheet(place.id);
          mapFocusBus.emit(place.id);
        }}
      >
        <div className="flex items-baseline gap-1.5">
          {starred && <span className="shrink-0 text-sm leading-none text-amber-500">★</span>}
          <span className={`truncate text-[15px] font-medium ${done ? 'text-gray-400 line-through' : ''}`}>
            {place.name}
          </span>
          {place.michelin && (
            <span className="shrink-0 text-xs font-semibold text-red-600" title="Michelin">
              ✱
            </span>
          )}
          {needsCheck && (
            <span
              className="mt-0.5 h-2 w-2 shrink-0 self-center rounded-full bg-amber-400"
              title={place.verify}
              aria-label="needs verification"
            />
          )}
          {isCustomPlaceId(place.id) && (
            <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500">
              added
            </span>
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-xs text-gray-500">
          {place.rating != null && (
            <span>
              ★ {place.rating.toFixed(1)}
              {reviews && <span className="text-gray-400"> ({reviews})</span>}
            </span>
          )}
          {band && <span className={band === 'MYR!' ? 'font-semibold text-red-600' : ''}>{band}</span>}
          {place.cuisine && <span>{place.cuisine}</span>}
          <span className="text-gray-400">{place.type === 'eat' ? 'eat' : place.type === 'visit' ? 'visit' : 'eat+visit'}</span>
        </div>
        {place.note && <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-gray-600">{place.note}</p>}
        {alt && (
          <span className="mt-1 inline-block rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">
            ⇄ pick one · {alt.name}
          </span>
        )}
      </button>
      <div className="flex shrink-0 items-center pr-1">
        <button
          type="button"
          aria-label={starred ? 'unstar' : 'star'}
          aria-pressed={starred}
          onClick={() => toggleStar(place.id)}
          className={`flex h-11 w-11 items-center justify-center rounded-full text-xl ${
            starred ? 'text-amber-500' : 'text-gray-300 active:text-amber-400'
          }`}
        >
          {starred ? '★' : '☆'}
        </button>
        <button
          type="button"
          aria-label={hidden ? 'unhide' : 'hide'}
          aria-pressed={hidden}
          onClick={() => toggleHide(place.id)}
          className={`flex h-11 w-11 items-center justify-center rounded-full text-lg ${
            hidden ? 'text-gray-700' : 'text-gray-300 active:text-gray-600'
          }`}
        >
          ✕
        </button>
      </div>
    </div>
  );
});
