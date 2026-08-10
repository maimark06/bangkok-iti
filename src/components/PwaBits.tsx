import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/**
 * The update toast (§9): four people open this once and never think about it
 * again — without this they'd run a stale build for the whole trip.
 */
export function UpdateToast() {
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    if (!offlineReady) return;
    const t = setTimeout(() => setOfflineReady(false), 3500);
    return () => clearTimeout(t);
  }, [offlineReady, setOfflineReady]);

  if (needRefresh) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-x-3 bottom-20 z-[1100] flex items-center justify-between gap-3 rounded-xl bg-gray-900 px-4 py-3 text-white shadow-2xl lg:left-auto lg:right-4 lg:w-80"
      >
        <p className="text-sm font-medium">New version ready.</p>
        <button
          type="button"
          onClick={() => updateServiceWorker(true)}
          className="h-9 shrink-0 rounded-lg bg-amber-400 px-3 text-sm font-bold text-amber-950"
        >
          Reload
        </button>
      </div>
    );
  }
  if (offlineReady) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-x-3 bottom-20 z-[1100] rounded-xl bg-gray-900 px-4 py-3 text-sm font-medium text-white shadow-2xl lg:left-auto lg:right-4 lg:w-80"
      >
        Saved for offline — works with no signal now. ✓
      </div>
    );
  }
  return null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

const DISMISS_KEY = 'bkk:v1:installHintDismissed';
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Install affordance: real prompt on Android/Chrome, instructions on iOS. */
export function InstallHint() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1' || isStandalone();
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (dismissed) return null;
  const showIOSHint = isIOS() && !installEvent;
  if (!installEvent && !showIOSHint) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* fine */
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2.5">
      <p className="text-[13px] leading-snug text-gray-700">
        {showIOSHint ? (
          <>
            <span className="font-semibold">Keep it on your phone:</span> Share&nbsp;
            <span aria-hidden>⎋</span> → “Add to Home Screen”. Works offline after that.
          </>
        ) : (
          <span className="font-semibold">Install the app — works offline, no roaming needed.</span>
        )}
      </p>
      <div className="flex shrink-0 items-center gap-1">
        {installEvent && (
          <button
            type="button"
            onClick={() => {
              void installEvent.prompt();
              dismiss();
            }}
            className="h-9 rounded-lg bg-gray-900 px-3 text-sm font-bold text-white"
          >
            Install
          </button>
        )}
        <button type="button" aria-label="dismiss" onClick={dismiss} className="flex h-9 w-9 items-center justify-center rounded-full text-gray-400">
          ✕
        </button>
      </div>
    </div>
  );
}
