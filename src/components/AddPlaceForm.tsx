import { useEffect, useState } from 'react';
import { zones } from '../lib/data';
import { addCustomPlace, newCustomPlaceId, updateCustomPlace } from '../lib/storage';
import type { Place, PlaceType, ZoneId } from '../lib/types';
import { Sheet } from './Sheet';

const TYPES: { id: PlaceType; label: string }[] = [
  { id: 'eat', label: 'Eat' },
  { id: 'visit', label: 'Visit' },
  { id: 'both', label: 'Both' },
];

const field = 'h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-[15px]';

export default function AddPlaceForm({ editing, onClose }: { editing?: Place; onClose: () => void }) {
  const [name, setName] = useState(editing?.name ?? '');
  const [type, setType] = useState<PlaceType>(editing?.type ?? 'eat');
  const [zone, setZone] = useState<ZoneId | ''>(editing?.zone ?? '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [duration, setDuration] = useState(editing?.durationMin ? String(editing.durationMin) : '');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const valid = name.trim().length > 0 && zone !== '';

  function save() {
    setTouched(true);
    if (!valid) return;
    const mins = Number(duration);
    const place: Place = {
      id: editing?.id ?? newCustomPlaceId(),
      name: name.trim(),
      type,
      zone: zone as ZoneId,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(Number.isFinite(mins) && mins > 0 ? { durationMin: Math.round(mins) } : {}),
    };
    if (editing) updateCustomPlace(place);
    else addCustomPlace(place);
    onClose();
  }

  return (
    <Sheet label={editing ? 'Edit place' : 'Add a place'} onClose={onClose}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{editing ? 'Edit place' : 'Add a place'}</h2>
        <button
          type="button"
          aria-label="close"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-500"
        >
          ✕
        </button>
      </div>

      <label className="mt-3 block">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Name</span>
        <input
          autoFocus={false}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Pa Nee Kung Chae Nam Pla"
          className={`mt-1 ${field} ${touched && !name.trim() ? 'border-red-400' : ''}`}
        />
      </label>

      <div className="mt-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Type</span>
        <div className="mt-1 flex rounded-xl bg-gray-100 p-1">
          {TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={type === t.id}
              onClick={() => setType(t.id)}
              className={`h-10 flex-1 rounded-lg text-sm font-bold ${
                type === t.id ? 'bg-white text-gray-900 shadow' : 'text-gray-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <label className="mt-3 block">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Zone</span>
        <select
          value={zone}
          onChange={(e) => setZone(e.target.value as ZoneId)}
          className={`mt-1 ${field} ${touched && !zone ? 'border-red-400' : ''}`}
        >
          <option value="">Pick a zone…</option>
          {zones
            .filter((z) => z.id !== 'unknown')
            .map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
        </select>
        <span className="mt-1 block text-[11px] text-gray-500">
          No map pin — it'll sit in this zone's group in the list.
        </span>
      </label>

      <label className="mt-3 block">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Note (optional)</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="what to order, who recommended it…"
          className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-[15px]"
        />
      </label>

      <label className="mt-3 block">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Minutes (optional)</span>
        <input
          value={duration}
          onChange={(e) => setDuration(e.target.value.replace(/[^0-9]/g, ''))}
          inputMode="numeric"
          placeholder="70"
          className={`mt-1 ${field}`}
        />
      </label>

      <button
        type="button"
        onClick={save}
        disabled={!valid && touched}
        className="mt-4 h-12 w-full rounded-xl bg-gray-900 text-[15px] font-bold text-white disabled:opacity-40"
      >
        {editing ? 'Save changes' : 'Add to my list'}
      </button>
      {touched && !valid && (
        <p className="mt-1 text-center text-xs font-medium text-red-600">A name and a zone are needed.</p>
      )}
    </Sheet>
  );
}
