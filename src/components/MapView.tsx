import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { HOTEL, placeById, places, zoneById, zones } from '../lib/data';
import { DAY_META, effectiveDay, getItinerary } from '../lib/itinerary';
import type { Place, ZoneId } from '../lib/types';
import { hoverBus, mapFocusBus, scrollPlaceIntoView } from '../state/bus';
import { useDone, useItinerary, useShortlist } from '../state/hooks';
import { useUI } from '../state/ui';

const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const CENTER: L.LatLngTuple = [13.745, 100.525];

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

function baseStyle(p: Place, starred: boolean, done: boolean, dimmed: boolean): L.PathOptions & { radius: number } {
  const color = zoneById.get(p.zone)?.color ?? '#999';
  return {
    radius: starred ? 9 : 7,
    color,
    weight: starred ? 2.5 : 2,
    fillColor: color,
    fillOpacity: dimmed ? 0.08 : done ? 0.15 : starred ? 0.85 : 0.3,
    opacity: dimmed ? 0.25 : done ? 0.45 : 1,
    dashArray: p.geoApprox ? '2 3' : undefined,
  };
}

export default function MapView({ visible }: { visible: boolean }) {
  const holder = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef(new Map<string, L.CircleMarker>());
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const hoveredRef = useRef<string | null>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const shortlist = useShortlist();
  const done = useDone();
  const itinerary = useItinerary();
  const { tab, selectedDay, openSheet } = useUI();

  const starredSet = useMemo(() => new Set(shortlist.starred), [shortlist.starred]);
  const hiddenSet = useMemo(() => new Set(shortlist.hidden), [shortlist.hidden]);
  const doneSet = useMemo(() => new Set(done), [done]);

  // The numbered day route is drawn while the Plan tab drives the map (§1a).
  const routeIds = tab === 'plan' ? effectiveDay(itinerary ?? getItinerary(), selectedDay) : null;
  const routeSet = useMemo(() => (routeIds ? new Set(routeIds) : null), [routeIds]);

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

  // --- markers: presence + style follow filters/shortlist/done/route ------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = markersRef.current;

    for (const p of places) {
      const show = passes(p, filters, starredSet, hiddenSet);
      let m = markers.get(p.id);
      if (show && !m) {
        m = L.circleMarker([p.lat!, p.lng!], baseStyle(p, starredSet.has(p.id), doneSet.has(p.id), false));
        m.bindTooltip(p.name, { direction: 'top', offset: [0, -6] });
        m.on('click', () => {
          openSheet(p.id);
          scrollPlaceIntoView(p.id);
        });
        m.on('mouseover', () => {
          document.querySelector(`[data-place-row="${CSS.escape(p.id)}"]`)?.classList.add('row-hover');
          m!.setRadius(11);
          m!.bringToFront();
        });
        m.on('mouseout', () => {
          document.querySelector(`[data-place-row="${CSS.escape(p.id)}"]`)?.classList.remove('row-hover');
          m!.setStyle(baseStyle(p, starredSet.has(p.id), doneSet.has(p.id), routeSet ? !routeSet.has(p.id) : false));
          m!.setRadius(baseStyle(p, starredSet.has(p.id), doneSet.has(p.id), false).radius);
        });
        m.addTo(map);
        markers.set(p.id, m);
      } else if (!show && m) {
        m.remove();
        markers.delete(p.id);
      } else if (m) {
        const dimmed = routeSet ? !routeSet.has(p.id) : false;
        const s = baseStyle(p, starredSet.has(p.id), doneSet.has(p.id), dimmed);
        m.setStyle(s);
        m.setRadius(s.radius);
      }
    }
  }, [filters, starredSet, hiddenSet, doneSet, routeSet, openSheet]);

  // --- numbered day route (Plan tab) --------------------------------------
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

  // --- hover link: list row -> pin ----------------------------------------
  useEffect(
    () =>
      hoverBus.on((id) => {
        const markers = markersRef.current;
        const prev = hoveredRef.current;
        if (prev && markers.has(prev)) {
          const p = placeById.get(prev)!;
          const s = baseStyle(p, starredSet.has(prev), doneSet.has(prev), routeSet ? !routeSet.has(prev) : false);
          markers.get(prev)!.setStyle(s);
          markers.get(prev)!.setRadius(s.radius);
        }
        hoveredRef.current = id;
        if (id && markers.has(id)) {
          const m = markers.get(id)!;
          m.setStyle({ weight: 4, fillOpacity: 0.9, opacity: 1 });
          m.setRadius(11);
          m.bringToFront();
        }
      }),
    [starredSet, doneSet, routeSet]
  );

  // --- focus link: row/sheet click -> pan ---------------------------------
  useEffect(
    () =>
      mapFocusBus.on((id) => {
        const p = placeById.get(id);
        const map = mapRef.current;
        if (!map || !p || p.lat == null || p.lng == null) return;
        map.setView([p.lat, p.lng], Math.max(map.getZoom(), 15), { animate: true });
      }),
    []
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

  const chip = (active: boolean) =>
    `h-8 shrink-0 rounded-full px-3 text-xs font-semibold ${active ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 shadow'}`;

  return (
    <div className="relative h-full w-full">
      <div ref={holder} className="h-full w-full" />
      <div className="absolute inset-x-0 top-0 z-[1000] flex gap-1.5 overflow-x-auto p-2" style={{ scrollbarWidth: 'none' }}>
        <button
          type="button"
          className={chip(filters.type !== 'all')}
          onClick={() =>
            setFilters((f) => ({ ...f, type: f.type === 'all' ? 'eat' : f.type === 'eat' ? 'visit' : 'all' }))
          }
        >
          {filters.type === 'all' ? 'Eat + visit' : filters.type === 'eat' ? 'Eat' : 'Visit'}
        </button>
        <button type="button" className={chip(filters.starredOnly)} onClick={() => setFilters((f) => ({ ...f, starredOnly: !f.starredOnly }))}>
          ★
        </button>
        <button type="button" className={chip(filters.michelin)} onClick={() => setFilters((f) => ({ ...f, michelin: !f.michelin }))}>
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
          className="h-8 shrink-0 rounded-full bg-white px-2 text-xs font-semibold text-gray-600 shadow"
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
          Fit
        </button>
      </div>
      {tab === 'plan' && routeIds && (
        <div className="absolute bottom-2 left-2 z-[1000] rounded-full bg-gray-900/90 px-3 py-1.5 text-xs font-semibold text-white">
          {DAY_META[selectedDay].label} route — tap a day card to switch
        </div>
      )}
    </div>
  );
}
