import { useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent, DragOverEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { estimatedDurationMin, META, placeById, places, zoneById, zones } from '../lib/data';
import { minutesLabel } from '../lib/format';
import {
  DAY_META,
  DAY_ORDER,
  SEED,
  addToDay,
  analyzeDay,
  dayTripOverbooking,
  effectiveDay,
  getItinerary,
  itineraryAsText,
  moveAcrossDays,
  moveWithinDay,
  notThisTrip,
  removeFromDay,
  setSundayDayTrip,
} from '../lib/itinerary';
import { copyText } from '../lib/clipboard';
import { dayCost, tripCost } from '../lib/costs';
import { InstallHint } from './PwaBits';
import type { DayId, ItineraryState } from '../lib/types';
import { mapFocusBus } from '../state/bus';
import { useItinerary, useShortlist } from '../state/hooks';
import { useUI } from '../state/ui';

const REAL_HOURS = 24; // §0: ~35h on the ground minus heat, transit, rest

function RealityCard() {
  const wantHours = Math.round(places.reduce((s, p) => s + estimatedDurationMin(p), 0) / 60);
  const pct = Math.round((REAL_HOURS / wantHours) * 100);
  return (
    <div className="rounded-xl bg-gray-900 p-4 text-white">
      <p className="text-lg font-bold">4 days · ~{REAL_HOURS}h of real time</p>
      <p className="mt-0.5 text-sm text-gray-300">
        {META.capturedCount} places saved (+{META.missingEntries} never loaded) · ~{wantHours}h of wants
      </p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-700">
        <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-xs font-semibold text-amber-400">{pct}% will fit. That’s the whole point.</p>
    </div>
  );
}

function Stop({
  id,
  index,
  day,
  sortable,
}: {
  id: string;
  index: number;
  day: DayId;
  sortable: boolean;
}) {
  const place = placeById.get(id);
  const { openSheet, setSelectedDay } = useUI();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: !sortable,
  });
  if (!place) return null;
  const zone = zoneById.get(place.zone);
  const needsCheck = !!place.verify && !place.hoursVerified;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 ${isDragging ? 'z-10 opacity-70 shadow-lg' : ''}`}
    >
      {sortable ? (
        <button
          type="button"
          className="flex h-9 w-7 shrink-0 cursor-grab touch-none items-center justify-center text-gray-300"
          aria-label="drag to reorder"
          {...attributes}
          {...listeners}
        >
          ⠿
        </button>
      ) : (
        <span className="w-7 shrink-0" />
      )}
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gray-900 text-[11px] font-bold text-white">
        {index + 1}
      </span>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: zone?.color }} />
      <button
        type="button"
        className="min-w-0 flex-1 truncate text-left text-[14px] font-medium"
        onClick={() => {
          setSelectedDay(day);
          openSheet(place.id);
          mapFocusBus.emit(place.id);
        }}
      >
        {place.name}
        {needsCheck && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-400 align-middle" />}
      </button>
      <span className="shrink-0 text-xs text-gray-400">{minutesLabel(estimatedDurationMin(place))}</span>
      {sortable && (
        <button
          type="button"
          aria-label="remove from day"
          onClick={() => removeFromDay(day, id)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-300 active:text-red-500"
        >
          ✕
        </button>
      )}
    </div>
  );
}

function AddPlacePicker({ day, onClose }: { day: DayId; onClose: () => void }) {
  const shortlist = useShortlist();
  const [showAll, setShowAll] = useState(false);
  const state = getItinerary();
  const slotted = new Set(DAY_ORDER.flatMap((d) => state.days[d]));
  const starredSet = new Set(shortlist.starred);
  const hiddenSet = new Set(shortlist.hidden);

  const candidates = zones
    .map((z) => ({
      zone: z,
      items: places.filter(
        (p) =>
          p.zone === z.id &&
          !slotted.has(p.id) &&
          !hiddenSet.has(p.id) &&
          (showAll || starredSet.has(p.id))
      ),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/40 lg:justify-center lg:p-8">
      <div className="mx-auto flex max-h-[80dvh] w-full max-w-md flex-col rounded-t-2xl bg-white lg:rounded-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 p-3">
          <h3 className="text-sm font-bold">Add to {DAY_META[day].label}</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAll(!showAll)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${showAll ? 'bg-gray-900 text-white' : 'bg-amber-100 text-amber-900'}`}
            >
              {showAll ? 'All places' : '★ Starred only'}
            </button>
            <button type="button" onClick={onClose} aria-label="close" className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100">
              ✕
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {candidates.length === 0 && (
            <p className="p-4 text-center text-sm text-gray-500">
              {showAll ? 'Everything is already slotted or hidden.' : 'No unslotted starred places — star some first, or switch to all.'}
            </p>
          )}
          {candidates.map(({ zone, items }) => (
            <div key={zone.id} className="mb-2">
              <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{zone.name}</p>
              {items.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    addToDay(day, p.id);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left active:bg-gray-100"
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: zone.color }} />
                  <span className="min-w-0 flex-1 truncate text-[14px]">{p.name}</span>
                  <span className="text-xs text-gray-400">{minutesLabel(estimatedDurationMin(p))}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DayCard({ day, state }: { day: DayId; state: ItineraryState }) {
  const meta = DAY_META[day];
  const ids = effectiveDay(state, day);
  const swapped = day === 'sun' && state.sundayDayTrip != null;
  const analysis = useMemo(() => analyzeDay(ids, meta.availableMin), [ids, meta.availableMin]);
  const cost = useMemo(() => dayCost(ids), [ids]);
  const [adding, setAdding] = useState(false);
  const { selectedDay, setSelectedDay } = useUI();
  const { setNodeRef: setDropRef } = useDroppable({ id: `day:${day}` });

  return (
    <section
      className={`rounded-xl border bg-gray-50 p-3 ${selectedDay === day ? 'border-gray-400' : 'border-gray-200'}`}
      onClick={() => setSelectedDay(day)}
    >
      <header className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">{meta.label}</h2>
          <p className="text-xs text-gray-500">{meta.sub}</p>
        </div>
        <p className="text-right text-xs text-gray-500">
          {minutesLabel(analysis.durationMin)} planned
          {analysis.overflowMin > 0 && (
            <span className="block font-semibold text-red-600">+{analysis.overflowMin}m over budget</span>
          )}
          {cost.total > 0 && (
            <span className="block">
              ~฿{cost.total.toLocaleString()} pp
              {cost.unpriced > 0 && <span className="text-gray-400"> +{cost.unpriced} unpriced</span>}
            </span>
          )}
        </p>
      </header>

      {analysis.zones.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {analysis.zones.map((z) => {
            const greyed = analysis.lockZone && z.id !== analysis.lockZone.id;
            return (
              <span
                key={z.id}
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold text-white ${greyed ? 'opacity-35' : ''}`}
                style={{ background: z.color }}
              >
                {z.name.split(' /')[0].split(' (')[0]}
              </span>
            );
          })}
          <span className="self-center text-[11px] text-gray-400">
            {analysis.hops} zone hop{analysis.hops === 1 ? '' : 's'}
          </span>
        </div>
      )}

      {analysis.zoneWarning && (
        <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
          {analysis.zoneWarning}
        </p>
      )}
      {analysis.lockZone && (
        <p className="mt-2 rounded-lg border border-gray-300 bg-gray-100 px-2.5 py-1.5 text-xs font-medium text-gray-700">
          {analysis.lockZone.name} owns this day — it’s a full day on its own.
          {analysis.lockViolators.length > 0 && (
            <span className="block font-semibold text-red-600">
              Doesn’t fit: {analysis.lockViolators.map((p) => p.name).join(', ')}
            </span>
          )}
        </p>
      )}
      {analysis.hourRisks.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-1 text-[11px] leading-snug text-amber-700">
          <span className="font-semibold">● Unverified hours:</span>
          {analysis.hourRisks.map((p) => p.name).join(' · ')}
        </p>
      )}
      {meta.hint && <p className="mt-2 text-[11px] italic leading-snug text-gray-500">{meta.hint}</p>}

      {day === 'sun' && (
        <div className="mt-2 flex gap-1 rounded-lg bg-gray-200 p-1 text-[11px] font-semibold">
          {(
            [
              [null, 'Siam + Banthat Thong'],
              ['daytrip_east', 'Ancient City day'],
              ['daytrip_west', 'Maeklong day'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => setSundayDayTrip(mode)}
              className={`flex-1 rounded-md px-1 py-1.5 ${state.sundayDayTrip === mode ? 'bg-white shadow' : 'text-gray-500'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {swapped && (
        <p className="mt-2 text-[11px] leading-snug text-gray-500">
          Displaced:{' '}
          {state.days.sun
            .map((id) => placeById.get(id)?.name)
            .filter(Boolean)
            .join(', ')}
        </p>
      )}

      <div ref={setDropRef} className="mt-2 space-y-1">
        <SortableContext items={swapped ? [] : ids} strategy={verticalListSortingStrategy}>
          {ids.map((id, i) => (
            <Stop key={id} id={id} index={i} day={day} sortable={!swapped} />
          ))}
        </SortableContext>
        {ids.length === 0 && <p className="px-2 py-3 text-center text-xs text-gray-400">Nothing slotted.</p>}
      </div>

      {!swapped && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-2 h-10 w-full rounded-lg border border-dashed border-gray-300 text-sm font-semibold text-gray-500 active:bg-gray-100"
        >
          + Add place
        </button>
      )}
      {adding && <AddPlacePicker day={day} onClose={() => setAdding(false)} />}
    </section>
  );
}

function NotThisTrip({ state }: { state: ItineraryState }) {
  const shortlist = useShortlist();
  const { openSheet } = useUI();
  const hiddenSet = useMemo(() => new Set(shortlist.hidden), [shortlist.hidden]);
  const cut = useMemo(() => notThisTrip(state, hiddenSet), [state, hiddenSet]);
  const byZone = zones
    .map((z) => ({ zone: z, items: cut.filter((p) => p.zone === z.id) }))
    .filter((g) => g.items.length > 0);

  return (
    <details className="rounded-xl border border-gray-200 bg-white p-3">
      <summary className="cursor-pointer text-sm font-bold text-gray-700">
        Not this trip · {cut.length} places
        <span className="block text-xs font-normal text-gray-400">
          Seeing the list is what makes the tradeoff fair.
        </span>
      </summary>
      <div className="mt-2 space-y-2">
        {byZone.map(({ zone, items }) => (
          <p key={zone.id} className="text-[13px] leading-relaxed text-gray-600">
            <span className="font-semibold" style={{ color: zone.color }}>
              {zone.name.split(' /')[0]}:
            </span>{' '}
            {items.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ', '}
                <button type="button" className="underline decoration-gray-300 underline-offset-2" onClick={() => openSheet(p.id)}>
                  {p.name}
                </button>
              </span>
            ))}
          </p>
        ))}
      </div>
    </details>
  );
}

export default function PlanView() {
  const stored = useItinerary();
  // The store starts null; the seed applies on first read without a write so a
  // fresh device sees the §7 plan immediately.
  const state = stored ?? SEED;
  const [copied, setCopied] = useState(false);
  const overbooked = dayTripOverbooking(state);
  const trip = useMemo(() => tripCost(state), [state]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } })
  );

  const findDay = (placeId: string): DayId | undefined =>
    DAY_ORDER.find((d) => state.days[d].includes(placeId));

  function onDragOver(e: DragOverEvent) {
    const { active, over } = e;
    if (!over) return;
    const fromDay = findDay(String(active.id));
    const overId = String(over.id);
    const toDay = (overId.startsWith('day:') ? overId.slice(4) : findDay(overId)) as DayId | undefined;
    if (!fromDay || !toDay || fromDay === toDay) return;
    const toIndex = overId.startsWith('day:')
      ? state.days[toDay].length
      : state.days[toDay].indexOf(overId);
    moveAcrossDays(String(active.id), fromDay, toDay, Math.max(0, toIndex));
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const day = findDay(String(active.id));
    if (!day) return;
    const from = state.days[day].indexOf(String(active.id));
    const to = state.days[day].indexOf(String(over.id));
    if (from >= 0 && to >= 0) moveWithinDay(day, from, to);
  }

  return (
    <div className="space-y-3 p-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold">Bangkok · 14–17 Aug</h1>
        <button
          type="button"
          onClick={async () => {
            if (await copyText(itineraryAsText(state))) {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }
          }}
          className="rounded-full bg-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-700"
        >
          {copied ? 'Copied ✓' : 'Export as text'}
        </button>
      </div>

      <RealityCard />
      <p className="px-1 text-xs text-gray-500">
        Trip estimate: <span className="font-semibold text-gray-700">~฿{trip.total.toLocaleString()} pp</span> — listed
        food prices + transit only{trip.unpriced > 0 && `; ${trip.unpriced} slotted places have no priced data`}. Entry
        fees not included.
      </p>
      <InstallHint />

      {overbooked && (
        <p className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
          {overbooked}
        </p>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragOver={onDragOver} onDragEnd={onDragEnd}>
        <div className="space-y-3">
          {DAY_ORDER.map((day) => (
            <DayCard key={day} day={day} state={state} />
          ))}
        </div>
      </DndContext>

      <NotThisTrip state={state} />
    </div>
  );
}
