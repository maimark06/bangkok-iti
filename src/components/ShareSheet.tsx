import { useEffect, useMemo, useState } from 'react';
import { copyText } from '../lib/clipboard';
import { getItinerary } from '../lib/itinerary';
import { MAX_URL_LENGTH, shareUrl } from '../lib/share';
import { shareNameStore } from '../lib/storage';
import { useCustomPlaces } from '../state/hooks';
import { Sheet } from './Sheet';

export default function ShareSheet({ onClose }: { onClose: () => void }) {
  const custom = useCustomPlaces();
  const [from, setFrom] = useState(() => shareNameStore.get());
  // With nothing added yet the plan is the only thing worth sending, so it
  // starts on — otherwise the link would carry nothing at all.
  const [includePlan, setIncludePlan] = useState(custom.length === 0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const url = useMemo(
    () => shareUrl({ from, places: custom, ...(includePlan ? { plan: getItinerary() } : {}) }),
    [from, custom, includePlan]
  );
  const tooLong = url.length > MAX_URL_LENGTH;
  const nothingToSend = custom.length === 0 && !includePlan;

  return (
    <Sheet label="Share added places" onClose={onClose}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Share what you added</h2>
        <button
          type="button"
          aria-label="close"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-500"
        >
          ✕
        </button>
      </div>

      <p className="mt-1 text-[13px] leading-snug text-gray-600">
        {custom.length > 0 ? (
          <>
            Makes a link carrying your {custom.length} added{' '}
            {custom.length === 1 ? 'place' : 'places'}. Whoever opens it can add them to their own list.
          </>
        ) : (
          <>
            You haven't added any places yet — but you can still send your plan. Anything you add later
            goes into the link too.
          </>
        )}{' '}
        Your stars stay yours — they're not in the link.
      </p>

      <label className="mt-3 block">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          Your name (optional)
        </span>
        <input
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            shareNameStore.set(e.target.value);
          }}
          placeholder="so they know who sent it"
          className="mt-1 h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-[15px]"
        />
      </label>

      <label className="mt-3 flex items-start gap-2.5 rounded-lg bg-gray-50 p-3">
        <input
          type="checkbox"
          checked={includePlan}
          onChange={(e) => setIncludePlan(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0"
        />
        <span className="text-[13px] leading-snug text-gray-700">
          <span className="font-semibold">Also send my plan.</span> They'll be asked before it replaces
          theirs — it never overwrites anything silently.
        </span>
      </label>

      {nothingToSend ? (
        <p className="mt-3 rounded-lg bg-gray-100 px-3 py-2 text-[13px] text-gray-600">
          Nothing to send yet — add a place on the Places tab, or tick the plan above.
        </p>
      ) : tooLong ? (
        <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          This link is {url.length} characters — long enough that some chat apps will cut it in half. Send
          fewer places, or leave the plan out.
        </p>
      ) : (
        <p className="mt-3 truncate rounded-lg bg-gray-100 px-3 py-2 font-mono text-[11px] text-gray-500">
          {url}
        </p>
      )}

      <button
        type="button"
        disabled={tooLong || nothingToSend}
        onClick={async () => {
          if (await copyText(url)) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }
        }}
        className="mt-3 h-12 w-full rounded-xl bg-gray-900 text-[15px] font-bold text-white disabled:opacity-40"
      >
        {copied ? 'Copied ✓' : 'Copy link'}
      </button>
    </Sheet>
  );
}
