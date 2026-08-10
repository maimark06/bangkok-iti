import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { HOTEL, placeById, places, zoneById, zones } from '../lib/data';
import { DAY_META, DAY_ORDER, effectiveDay, getItinerary } from '../lib/itinerary';
import type { Place, ZoneId } from '../lib/types';
import { hoverBus, mapFocusBus, scrollPlaceIntoView } from '../state/bus';
import { useDone, useItinerary, useShortlist } from '../state/hooks';
import { useUI } from '../state/ui';

const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const CENTER: L.LatLngTuple = [13.745, 100.525];

// Hover is a pointer-device affordance. Touch browsers synthesise
// mouseover/mouseout around taps, so binding these on a phone left pins stuck
// in whatever style the handler happened to compute.
const CAN_HOVER = window.matchMedia('(hover: hover)').matches;
const isNarrow = () => !window.matchMedia('(min-width: 1024px)').matches;

interface Filters {
  type: 'all' | 'eat' | 'visit';
  starredOnly: boolean;
  michelin: boolean;
  priority: 'all' | 'A' | 'AB';
  zone: 'all' | ZoneId;
}

const DEFAULT_FILTERS: Filters = { type: 'all', starredOnly: false, michelin: false, priority: 'all', zone: 'all' };

function passes(p: Place, f: Filters, starred: ReadonlySet<string>, hidden: ReadonlySet<string>): boolean {
  if (p.lat == null || p.lng == null) return false;
  if (hidden.has(p.id)) return false; // hidden places never render (§5)
  if (f.type !== 'all' && p.type !== 'both' && p.type !== f.type) return false;
  if (f.starredOnly && !starred.has(p.id)) return false;
  if (f.michelin && !p.michelin) return false;
  if (f.priority === 'A' && p.priority !== 'A') return false;
  if (f.priority === 'AB' && (p.priority ?? 'C') === 'C') return false;
  if (f.zone !== 'all' && p.zone !== f.zone) return false;
  return true;
}

type PinStyle = L.PathOptions & { radius: number };

export default function MapView({ visible }: { visible: boolean }) {
  const holder = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef(new Map<string, L.CircleMarker>());
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const hoveredRef = useRef<string | null>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [showRoute, setShowRoute] = useState(true);
  const shortlist = useShortlist();
  const done = useDone();
  const itinerary = useItinerary();
  const { selectedDay, setSelectedDay, sheetId, openSheet } = useUI();

  const starredSet = useMemo(() => new Set(shortlist.starred), [shortlist.starred]);
  const hiddenSet = useMemo(() => new Set(shortlist.hidden), [shortlist.hidden]);
  const doneSet = useMemo(() => new Set(done), [done]);

  // The day's stops are drawn on every tab, not just Plan — on a phone the map
  // is the only place you can judge "is this near what I already planned?".
  const routeIds = showRoute ? effectiveDay(itinerary ?? getItinerary(), selectedDay) : null;
  const routeSet = useMemo(() => (routeIds ? new Set(routeIds) : null), [routeIds]);

  /**
   * One source of truth for pin appearance. Nothing is ever dimmed: every
   * saved place has to stay findable, which is the whole job of this screen.
   * Emphasis is additive — planned, starred and selected pins grow and fill.
   */
  const styleFor = useCallback(
    (p: Place): PinStyle => {
      const color = zoneById.get(p.zone)?.color ?? '#999';
      const starred = starredSet.has(p.id);
      const inRoute = routeSet?.has(p.id) ?? false;
      const isDone = doneSet.has(p.id);
      const selected = sheetId === p.id;
      return {
        radius: selected ? 12 : starred || inRoute ? 9 : 7,
        color: selected ? '#111827' : color,
        weight: selected ? 3.5 : starred || inRoute ? 2.5 : 2,
        fillColor: color,
        fillOpacity: isDone ? 0.2 : selected ? 0.95 : starred || inRoute ? 0.85 : 0.55,
        opacity: 1,
        dashArray: p.geoApprox ? '2 3' : undefined,
      };
    },
    [starredSet, doneSet, routeSet, sheetId]
  );

  // Leaflet handlers are bound once per marker, so they must never close over
  // styling state directly — they read the current function through this ref.
  const styleRef = useRef(styleFor);
  useEffect(() => {
    styleRef.current = styleFor;
  }, [styleFor]);

  const applyStyle = (m: L.CircleMarker, p: Place) => {
    const s = styleRef.current(p);
    m.setStyle(s);
    m.setRadius(s.radius);
  };

  /** Centre a place, nudging it clear of the bottom sheet on a phone. */
  const revealPlace = useCallback((p: Place, zoomIn: boolean) => {
    const map = mapRef.current;
    if (!map || p.lat == null || p.lng == null) return;
    if (zoomIn) map.setView([p.lat, p.lng], Math.max(map.getZoom(), 15), { animate: true });
    if (!isNarrow()) return;
    const h = map.getSize().y;
    const y = map.latLngToContainerPoint([p.lat, p.lng]).y;
    // Only shift when the pin would sit behind the sheet.
    if (y > h * 0.45) map.panBy([0, y - h * 0.3], { animate: true });
  }, []);

  // --- init once, never torn down: the single live map instance -----------
  useEffect(() => {
    if (!holder.current || mapRef.current) return;
    const map = L.map(holder.current, { zoomControl: false, tapHold: false });
    map.setView(CENTER, 12);
    L.tileLayer(OSM_URL, { attribution: OSM_ATTR, maxZoom: 19 }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    L.marker([HOTEL.lat, HOTEL.lng], {
      icon: L.divIcon({ className: '', html: '<div class="map-hotel">⌂ hotel</div>', iconSize: [64, 24], iconAnchor: [32, 12] }),
      zIndexOffset: 500,
    })
      .addTo(map)
      .bindTooltip(`${HOTEL.name} — ${HOTEL.nearestTransit}`);

    mapRef.current = map;
    routeLayerRef.current = L.layerGroup().addTo(map);
  }, []);

  // --- markers: presence follows filters, style follows everything else ---
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = markersRef.current;

    for (const p of places) {
      const show = passes(p, filters, starredSet, hiddenSet);
      const m = markers.get(p.id);
      if (show && !m) {
        const created = L.circleMarker([p.lat!, p.lng!], styleRef.current(p));
        created.bindTooltip(p.name, { direction: 'top', offset: [0, -6] });
        created.on('click', () => {
          openSheet(p.id);
          scrollPlaceIntoView(p.id);
          revealPlace(p, false);
        });
        if (CAN_HOVER) {
          created.on('mouseover', () => {
            document.querySelector(`[data-place-row="${CSS.escape(p.id)}"]`)?.classList.add('row-hover');
            created.setStyle({ weight: 4 });
            created.setRadius(styleRef.current(p).radius + 3);
            created.bringToFront();
          });
          created.on('mouseout', () => {
            document.querySelector(`[data-place-row="${CSS.escape(p.id)}"]`)?.classList.remove('row-hover');
            applyStyle(created, p);
          });
        }
        created.addTo(map);
        markers.set(p.id, created);
      } else if (!show && m) {
        m.remove();
        markers.delete(p.id);
      } else if (m) {
        applyStyle(m, p);
      }
    }
  }, [filters, starredSet, hiddenSet, styleFor, openSheet, revealPlace]);

  // Selected pin sits above its neighbours so it can't hide behind them.
  useEffect(() => {
    if (sheetId) markersRef.current.get(sheetId)?.bringToFront();
  }, [sheetId]);

  // --- numbered day route --------------------------------------------------
  useEffect(() => {
    const layer = routeLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!routeIds) return;
    const pts: L.LatLngTuple[] = [];
    routeIds.forEach((id, i) => {
      const p = placeById.get(id);
      if (!p || p.lat == null || p.lng == null) return;
      pts.push([p.lat, p.lng]);
      L.marker([p.lat, p.lng], {
        icon: L.divIcon({ className: '', html: `<div class="map-num">${i + 1}</div>`, iconSize: [22, 22], iconAnchor: [11, 11] }),
        zIndexOffset: 400,
        interactive: false,
      }).addTo(layer);
    });
    if (pts.length > 1)
      L.polyline(pts, { color: '#111827', weight: 2, dashArray: '5 5', opacity: 0.6 }).addTo(layer);
  }, [routeIds]);

  // --- hover link: list row -> pin (pointer devices only) ------------------
  useEffect(() => {
    if (!CAN_HOVER) return;
    return hoverBus.on((id) => {
      const markers = markersRef.current;
      const prev = hoveredRef.current;
      if (prev && markers.has(prev)) {
        const p = placeById.get(prev);
        if (p) applyStyle(markers.get(prev)!, p);
      }
      hoveredRef.current = id;
      const m = id ? markers.get(id) : undefined;
      const place = id ? placeById.get(id) : undefined;
      if (m && place) {
        m.setStyle({ weight: 4, fillOpacity: 0.95 });
        m.setRadius(styleRef.current(place).radius + 3);
        m.bringToFront();
      }
    });
  }, []);

  // --- focus link: row/sheet click -> pan ---------------------------------
  useEffect(
    () =>
      mapFocusBus.on((id) => {
        const p = placeById.get(id);
        if (p) revealPlace(p, true);
      }),
    [revealPlace]
  );

  // --- keep tiles honest when the container becomes visible/resizes -------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !holder.current) return;
    if (visible) map.invalidateSize();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(holder.current);
    return () => ro.disconnect();
  }, [visible]);

  const fitToSelection = () => {
    const map = mapRef.current;
    const pts = [...markersRef.current.values()].map((m) => m.getLatLng());
    if (!map || pts.length === 0) return;
    map.fitBounds(L.latLngBounds(pts).pad(0.15));
  };

  const fitToDay = () => {
    const map = mapRef.current;
    if (!map || !routeIds) return;
    const pts = routeIds
      .map((id) => placeById.get(id))
      .filter((p): p is Place => p?.lat != null)
      .map((p) => [p.lat!, p.lng!] as L.LatLngTuple);
    if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.3));
  };

  const chip = (active: boolean) =>
    `h-11 shrink-0 rounded-full px-3.5 text-xs font-semibold ${
      active ? 'bg-gray-900 text-white' : 'bg-white/95 text-gray-700 shadow'
    }`;

  // The chip rows float over the map, so the strips themselves must not eat
  // pans and taps — only the controls inside them are interactive.
  const overlayRow =
    'absolute inset-x-0 z-[1000] flex gap-1.5 overflow-x-auto p-2 pointer-events-none [&>*]:pointer-events-auto';

  return (
    <div className="relative h-full w-full">
      <div ref={holder} className="h-full w-full" />

      <div className={`${overlayRow} top-0`} style={{ scrollbarWidth: 'none' }}>
        <button
          type="button"
          className={chip(filters.type !== 'all')}
          onClick={() =>
            setFilters((f) => ({ ...f, type: f.type === 'all' ? 'eat' : f.type === 'eat' ? 'visit' : 'all' }))
          }
        >
          {filters.type === 'all' ? 'Eat + visit' : filters.type === 'eat' ? 'Eat' : 'Visit'}
        </button>
        <button
          type="button"
          aria-label="Show starred places only"
          aria-pressed={filters.starredOnly}
          className={chip(filters.starredOnly)}
          onClick={() => setFilters((f) => ({ ...f, starredOnly: !f.starredOnly }))}
        >
          ★
        </button>
        <button
          type="button"
          aria-pressed={filters.michelin}
          className={chip(filters.michelin)}
          onClick={() => setFilters((f) => ({ ...f, michelin: !f.michelin }))}
        >
          ✱ michelin
        </button>
        <button
          type="button"
          className={chip(filters.priority !== 'all')}
          onClick={() =>
            setFilters((f) => ({ ...f, priority: f.priority === 'all' ? 'A' : f.priority === 'A' ? 'AB' : 'all' }))
          }
        >
          {filters.priority === 'all' ? 'Any priority' : filters.priority === 'A' ? 'A only' : 'A + B'}
        </button>
        <select
          aria-label="Filter by zone"
          className="h-9 shrink-0 rounded-full bg-white/95 px-2 text-xs font-semibold text-gray-700 shadow"
          value={filters.zone}
          onChange={(e) => setFilters((f) => ({ ...f, zone: e.target.value as Filters['zone'] }))}
        >
          <option value="all">All zones</option>
          {zones
            .filter((z) => z.id !== 'unknown')
            .map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
        </select>
        <button type="button" className={chip(false)} onClick={fitToSelection}>
          Fit all
        </button>
      </div>

      {/* Day route control — bottom edge, in thumb reach. */}
      <div className={`${overlayRow} bottom-0 items-center`} style={{ scrollbarWidth: 'none' }}>
        <span className="shrink-0 rounded-full bg-gray-900/85 px-2.5 py-1.5 text-[11px] font-bold text-white">
          Day
        </span>
        {DAY_ORDER.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={showRoute && selectedDay === d}
            className={chip(showRoute && selectedDay === d)}
            onClick={() => {
              if (showRoute && selectedDay === d) {
                fitToDay();
                return;
              }
              setSelectedDay(d);
              setShowRoute(true);
            }}
          >
            {DAY_META[d].label.split(' ')[0]}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={!showRoute}
          className={chip(!showRoute)}
          onClick={() => setShowRoute(false)}
        >
          Off
        </button>
      </div>
    </div>
  );
}
