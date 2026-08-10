// Imperative links between the list and the map. Hover moves fast, so it
// never touches React state — the map restyles pins directly, and the list
// flashes rows via DOM. See §1a: the two-way link is the point of the layout.

type Handler<T> = (v: T) => void;

function createBus<T>() {
  const handlers = new Set<Handler<T>>();
  return {
    emit(v: T) {
      for (const h of handlers) h(v);
    },
    on(h: Handler<T>) {
      handlers.add(h);
      return () => {
        handlers.delete(h);
      };
    },
  };
}

/** Row hover → pin highlight (and pin hover → row highlight). */
export const hoverBus = createBus<string | null>();

/** Row/sheet click → pan the map to this place. */
export const mapFocusBus = createBus<string>();

/** Pin click → scroll the list to the row and flash it. */
export function scrollPlaceIntoView(id: string) {
  const el = document.querySelector<HTMLElement>(`[data-place-row="${CSS.escape(id)}"]`);
  if (!el) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  el.classList.remove('row-flash');
  // restart the animation if it was already flashing
  void el.offsetWidth;
  el.classList.add('row-flash');
  window.setTimeout(() => el.classList.remove('row-flash'), 1800);
}
