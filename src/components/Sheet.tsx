import type { ReactNode } from 'react';

/**
 * The shared bottom-sheet chrome: backdrop, safe-area padding, contained
 * overscroll so a scroll inside never drags the page behind it.
 */
export function Sheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <>
      {/* Above Leaflet: its panes sit at z-index 400 and its controls at 1000
          in this same stacking context, so anything lower is painted over by
          the map on desktop, where the map pane is always on screen. */}
      <div className="fixed inset-0 z-[1150] bg-black/30" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="fixed inset-x-0 bottom-0 z-[1200] max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-2xl bg-white p-4 shadow-2xl lg:inset-x-auto lg:left-1/2 lg:bottom-auto lg:top-1/2 lg:w-[26rem] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-2xl"
        style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
      >
        {children}
      </div>
    </>
  );
}
