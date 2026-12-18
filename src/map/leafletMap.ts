// The live map. Guarantee: the one place that touches Leaflet; it draws what the model says and reports taps, it decides nothing.
// One Leaflet map lives for the whole session and is moved into each new map screen, so a redraw of the page never resets the view.
// Copyright (c) Brass & Ember.
import { tankTap, treeTap } from './tapAction';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LAYERS, layerById, type MapLayer } from '../domain/tiles';
import type { TreeStatus } from '../domain/types';
import type { MapModel } from '../ui/field/map';
import { slopeLayer } from './terrainTiles';

export interface MapEvents {
  onTree(id: string): void;
  onTank(): void;
  onBlank(): void;
  /** A tap on empty ground while the measure tool is on. */
  onPoint(lat: number, lon: number): void;
  /** A drag took the map off the person, so "follow me" ends. */
  onDrag(): void;
  /** The map stopped moving; a redraw that waited for it can happen now. */
  onIdle(): void;
}

/** Dot size follows the zoom: small when the whole sugarbush shows so dots stay apart, larger up close for a finger. */
const radiusAt = (zoom: number): number => Math.max(4, Math.min(11, 4 + (zoom - 16) * 1.5));
const FILL: Record<TreeStatus, string> = { untapped: '#ffffff', tapped: '#e27a43', paused: '#e0b93e', removed: '#9a8c80' };

export interface LiveMap {
  /** Puts the map inside a freshly drawn screen and makes it measure itself again. */
  mount(slot: HTMLElement): void;
  update(m: MapModel): void;
  fit(): void;
  zoomBy(d: 1 | -1): void;
  /** Call after the box changed size (full screen, turning the phone). */
  resized(): void;
  zoom(): number;
  /** True while a finger or an animation is moving the map: the page must not be redrawn under it. */
  busy(): boolean;
  /** Turns the arrow on the blue dot in place (no redraw of the map); undefined hides it. */
  setHeading(h: { deg: number; rot: number } | undefined): void;
}

export function createLiveMap(ev: MapEvents): LiveMap {
  const el = document.createElement('div');
  el.className = 'map-host';
  const map = L.map(el, { zoomControl: false, attributionControl: true, maxZoom: 21, minZoom: 10, zoomSnap: 0.25, zoomDelta: 1, wheelPxPerZoomLevel: 90, ...(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? { zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false, inertia: false } : {}) });
  map.attributionControl.setPrefix(false);
  // WCAG 4.1.2: the focusable map box needs a name; arrow keys pan and + / - zoom (Leaflet's own), the buttons beside it do the same.
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', 'Map of the sugarbush. Arrow keys move it, plus and minus zoom. Tab reaches each tree.');
  // A redraw of the page moves the map into a new screen, which drops keyboard focus; the tree that was just chosen gets it back.
  let refocus: string | undefined;
  let scale: L.Control.Scale | undefined;
  let scaleMetric: boolean | undefined;
  map.setView([44.1, -121.5], 13); // a made-up starting point; the map fits the trees as soon as they load

  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A tree name is text, never markup.
  const label = (name: string): HTMLElement => { const s = document.createElement('span'); s.textContent = name.trim() || 'Unnamed tree'; return s; };
  let base: L.TileLayer | undefined;
  let baseId: string | undefined;
  const trees = new Map<string, L.CircleMarker>();
  let tank: L.Marker | undefined;
  const lines = L.layerGroup().addTo(map);
  const tools = L.layerGroup().addTo(map);
  let slope: L.GridLayer | undefined;
  let dot: L.Marker | undefined;
  let ring: L.Circle | undefined;
  const badges = L.layerGroup().addTo(map);
  const badged = new Map<string, L.Marker>();
  const turnArrow = (h: { rot: number } | undefined): void => {
    const a = dot?.getElement()?.querySelector<HTMLElement>('.here-arrow');
    if (!a) return;
    a.classList.toggle('is-off', !h);
    if (h) a.style.transform = `rotate(${h.rot.toFixed(1)}deg)`;
  };
  let fitted = false;
  let last: MapModel | undefined;
  let shown: string | undefined;
  let tapped: string | undefined;

  const setBase = (id: MapLayer['id']): void => {
    if (baseId === id) return;
    baseId = id;
    base?.remove();
    const l = layerById(id) ?? LAYERS[2]!;
    // crossOrigin makes the browser ask for the tile the way the offline copy was saved, so the saved copy answers.
    base = L.tileLayer(l.url, { maxNativeZoom: l.nativeZoom, maxZoom: 21, crossOrigin: true, attribution: l.attribution, keepBuffer: 3, updateWhenZooming: false, ...(id === 'street' ? { referrerPolicy: 'strict-origin-when-cross-origin' } : {}) }).addTo(map);
    base.bringToBack();
  };

  const labelOn = (): void => {
    el.classList.toggle('zoomed-in', map.getZoom() >= 19);
    const r = radiusAt(map.getZoom());
    for (const [id, c] of trees) c.setRadius(r + (last?.selected === id ? 3 : 0));
  };
  map.on('zoomend', labelOn);
  map.on('dragstart', () => ev.onDrag());
  map.on('click', (e: L.LeafletMouseEvent) => { if (last?.measuring) ev.onPoint(e.latlng.lat, e.latlng.lng); else ev.onBlank(); });
  let moving = false;
  map.on('movestart zoomstart', () => { moving = true; });
  map.on('moveend zoomend', () => { moving = false; ev.onIdle(); });

  const fitAll = (): void => {
    const pts: L.LatLngTuple[] = (last?.trees ?? []).map((t) => [t.lat, t.lon]);
    if (last?.tank) pts.push([last.tank.lat, last.tank.lon]);
    if (pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [16, 56], paddingBottomRight: [64, 28], maxZoom: 20, animate: !still });
  };

  return {
    mount(slot) {
      if (el.parentElement === slot) return;
      slot.append(el);
      map.invalidateSize();
    },
    busy: () => moving,
    update(m) {
      last = m;
      setBase(m.layer);
      const seen = new Set<string>();
      const photoSet = new Set(m.badges);
      for (const t of m.trees) {
        seen.add(t.id);
        let c = trees.get(t.id);
        const style: L.CircleMarkerOptions = {
          radius: radiusAt(map.getZoom()) + (m.selected === t.id ? 3 : 0), color: m.selected === t.id ? '#2b7de9' : t.status === 'untapped' ? '#2b2321' : '#ffffff',
          weight: m.selected === t.id ? 4 : 2.5, fillColor: FILL[t.status], fillOpacity: 1, bubblingMouseEvents: false,
        };
        if (!c) {
          c = L.circleMarker([t.lat, t.lon], style).addTo(map);
          c.bindTooltip(label(t.name), { permanent: true, direction: 'top', offset: [0, -8], className: 'tree-label' });
          c.on('click', () => { const a = treeTap(last?.measuring, t.id, t, last?.trees); if (a.kind === 'point') { ev.onPoint(a.lat, a.lon); return; } tapped = t.id; ev.onTree(t.id); }); // while measuring, a tree is just a place to measure from
          // WCAG 2.1.1 and 4.1.2: a dot is a button for the keyboard (Tab reaches it, Enter or Space picks it) and is named by tree and status.
          const node = c.getElement() as SVGElement | undefined;
          if (node) {
            node.setAttribute('tabindex', '0'); node.setAttribute('role', 'button');
            node.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') { e.preventDefault(); e.stopPropagation(); const a = treeTap(last?.measuring, t.id, t, last?.trees); if (a.kind === 'point') { ev.onPoint(a.lat, a.lon); return; } refocus = t.id; tapped = t.id; ev.onTree(t.id); } });
          }
          trees.set(t.id, c);
        } else c.setStyle(style);
        c.setLatLng([t.lat, t.lon]);
        c.getElement()?.setAttribute('aria-label', `${t.name.trim() || 'Unnamed tree'}, ${t.status === 'untapped' ? 'not tapped yet' : t.status}${photoSet.has(t.id) ? ', has a photo' : ''}${m.selected === t.id ? ', selected' : ''}`);
        c.getTooltip()?.setContent(label(t.name));
      }
      for (const [id, c] of trees) if (!seen.has(id)) { c.remove(); trees.delete(id); }
      // A small camera on each tree that has a photo. Drawn beside the dot, never tappable: the dot's own tap opens the sheet.
      const want = new Set(m.badges.filter((id) => trees.has(id)));
      for (const [id, b] of badged) if (!want.has(id)) { b.remove(); badged.delete(id); }
      for (const id of want) {
        const t = m.trees.find((x) => x.id === id);
        if (!t) continue;
        const b = badged.get(id);
        if (b) b.setLatLng([t.lat, t.lon]);
        else badged.set(id, L.marker([t.lat, t.lon], { icon: L.divIcon({ className: 'photo-badge', html: '<span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 4 7.2 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.2L15 4H9Zm3 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z"/></svg></span>', iconSize: [16, 16], iconAnchor: [-4, 22] }), interactive: false, keyboard: false, zIndexOffset: 500 }).addTo(badges));
      }

      if (m.tank) {
        const icon = L.divIcon({ className: 'tank-icon', html: '<span aria-hidden="true"></span>', iconSize: [22, 22], iconAnchor: [11, 11] });
        if (!tank) { tank = L.marker([m.tank.lat, m.tank.lon], { icon, title: m.tank.name, keyboard: true, bubblingMouseEvents: false }).addTo(map); tank.on('click', () => { const a = tankTap(last?.measuring, last?.tank); if (a.kind === 'point') ev.onPoint(a.lat, a.lon); else if (a.kind === 'open') ev.onTank(); }); }
        else tank.setLatLng([m.tank.lat, m.tank.lon]);
      } else if (tank) { tank.remove(); tank = undefined; }

      if (scaleMetric !== m.metric) { scale?.remove(); scale = L.control.scale({ imperial: !m.metric, metric: m.metric, position: 'bottomleft' }).addTo(map); scaleMetric = m.metric; }
      if (m.slope && !slope) { slope = slopeLayer().addTo(map); }
      else if (!m.slope && slope) { slope.remove(); slope = undefined; }
      el.classList.toggle('is-measuring', m.measuring);
      tools.clearLayers();
      if (m.measure.length) {
        const ll = m.measure.map((p) => [p.lat, p.lon] as L.LatLngTuple);
        for (const p of ll) L.circleMarker(p, { radius: 7, color: '#fff', weight: 3, fillColor: '#2b7de9', fillOpacity: 1, interactive: false }).addTo(tools);
        if (ll.length > 1) L.polyline(ll, { color: '#2b7de9', weight: 4, interactive: false }).addTo(tools);
      }
      if (m.track.length > 1) L.polyline(m.track.map((p) => [p.lat, p.lon] as L.LatLngTuple), { color: '#e8692d', weight: 4, interactive: false }).addTo(tools);
      lines.clearLayers();
      if (m.outline.length > 2) L.polygon(m.outline.map((p) => [p.lat, p.lon] as L.LatLngTuple), { color: '#f1c40f', weight: 3, fill: false, dashArray: '8 4', interactive: false }).addTo(lines);
      for (const ln of m.lines) if (ln.route.length > 1) L.polyline(ln.route.map((p) => [p.lat, p.lon] as L.LatLngTuple), { color: '#7db4ff', weight: 3, opacity: 0.9, dashArray: '2 6', interactive: false }).addTo(lines);

      if (m.here && !m.hideMe) {
        const ll: L.LatLngTuple = [m.here.lat, m.here.lon];
        const icon = L.divIcon({ className: 'here-icon', html: '<span class="here-arrow is-off" aria-hidden="true"></span><span class="here-dot"></span>', iconSize: [22, 22], iconAnchor: [11, 11] });
        if (!dot) { dot = L.marker(ll, { icon, interactive: false, zIndexOffset: 1000, keyboard: false }).addTo(map); ring = L.circle(ll, { radius: m.here.accuracyM, color: '#2b7de9', weight: 1, fillColor: '#2b7de9', fillOpacity: 0.15, interactive: false }).addTo(map); }
        else { dot.setLatLng(ll); ring?.setLatLng(ll).setRadius(m.here.accuracyM); }
        turnArrow(m.heading);
        if (m.follow) map.panTo(ll, { animate: !still, duration: 0.4 });
      } else { dot?.remove(); ring?.remove(); dot = undefined; ring = undefined; }

      if (!fitted && m.trees.length) { fitted = true; fitAll(); }
      // A tree chosen from the sheet or "Next" is brought into view; one tapped on the map is already there.
      const pick = m.selected ? m.trees.find((t) => t.id === m.selected) : undefined;
      if (pick && m.selected !== shown && m.selected !== tapped && !map.getBounds().pad(-0.15).contains([pick.lat, pick.lon])) map.panTo([pick.lat, pick.lon], { animate: !still });
      shown = m.selected;
      if (!m.selected) tapped = undefined;
      labelOn();
      // After the dots were moved and the lines redrawn: a moved element loses focus, so a dot the keyboard picked gets it back.
      // Only if focus is nowhere (on the page body), so a later redraw never steals it from something the person moved to.
      if (refocus) {
        const n = trees.get(refocus)?.getElement() as unknown as HTMLElement | undefined; refocus = undefined;
        if (n && (!document.activeElement || document.activeElement === document.body)) n.focus({ preventScroll: true });
      }
    },
    fit: fitAll,
    zoomBy(d) { map.setZoom(map.getZoom() + d); },
    resized() { map.invalidateSize(); },
    setHeading: turnArrow,
    zoom: () => map.getZoom(),
  };
}
