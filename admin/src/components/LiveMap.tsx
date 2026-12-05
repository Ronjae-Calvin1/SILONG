import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { AdminReport, Place } from "../api/types";
import { DEFAULT_CENTER, MAP_STYLE } from "./mapStyle";
import { isOpen, placeText, reportChips, reportTitle, timeAgo } from "./format";

export interface Layers {
  reports: boolean; // open "Needs help" reports
  hazards: boolean; // open hazards
  resolved: boolean; // closed reports in the list (they are there when the Resolved filter is on)
  places: boolean;
}

interface Props {
  reports: AdminReport[];
  places: Place[];
  layers: Layers;
  seenReportIds?: ReadonlySet<number>;
  selectedId: number | null;
  onSelect: (id: number) => void;
  compact?: boolean; // the small map on the phone's report detail
  zoomButtons?: boolean; // + and - buttons (computer); a phone zooms with two fingers
  me?: { latitude: number; longitude: number; heading?: number | null } | null; // the Admin's own position: a light blue arrow (phone)
  locate?: number; // each new number moves the map to `me` (the phone's My location button)
  reportPopup?: boolean; // computer: a short box over the selected report's pin (the full details are in the list)
}

const PULSE_WINDOW_MS = 5 * 60 * 1000;
// Zoomed out further than this (the whole province or Luzon in view), every pin is replaced by one plain pin,
// because they are too close together to tell apart. Tapping it zooms back in. The same rule as the user site.
const ONE_PIN_BELOW_ZOOM = 11;
const NO_SEEN_REPORTS: ReadonlySet<number> = new Set();

function pulseClass(r: AdminReport, unread: boolean, now: number): string {
  if (!unread || !isOpen(r) || r.status !== "new") return "";
  const createdAt = Date.parse(r.created_at);
  if (!Number.isFinite(createdAt) || now >= createdAt + PULSE_WINDOW_MS) return "";
  return r.kind === "help" ? "pin-pulse-help" : "pin-pulse-hazard";
}

function pinClass(r: AdminReport, unread: boolean, now: number): string {
  if (!isOpen(r)) return "pin pin-closed";
  const base = r.kind === "help" ? "pin pin-help" : "pin pin-hazard";
  const pulse = pulseClass(r, unread, now);
  return pulse ? `${base} ${pulse}` : base;
}

// Facility pins carry the same letter and colour as the user site's type badge: E, H or C.
const FACILITY_LETTER: Record<string, string> = { evacuation_center: "E", hospital: "H", clinic: "C" };
const FACILITY_NAME: Record<string, string> = { evacuation_center: "Evacuation center", hospital: "Hospital", clinic: "Clinic" };

function showReport(r: AdminReport, l: Layers): boolean {
  if (!isOpen(r)) return l.resolved;
  return r.kind === "help" ? l.reports : l.hazards;
}

// The short box over the selected report's pin (computer): type, chips, title, place and time.
// Built with textContent, so nothing from a report can ever be read as HTML.
function reportBox(r: AdminReport, places: Place[]): HTMLElement {
  const box = document.createElement("div");
  const top = document.createElement("div");
  top.className = "report-popup-top";
  const kind = document.createElement("span");
  kind.className = `card-kind kind-${r.kind}`;
  kind.textContent = r.kind === "help" ? "Needs help" : "Hazard";
  top.append(kind);
  for (const c of reportChips(r)) {
    const chip = document.createElement("span");
    chip.className = `chip chip-${c.tone}`;
    chip.textContent = c.text;
    top.append(chip);
  }
  const title = document.createElement("strong");
  title.className = "facility-popup-name";
  title.textContent = reportTitle(r);
  const place = document.createElement("span");
  place.className = "facility-popup-address";
  place.textContent = `${placeText(r, places)} · ${timeAgo(r.created_at)}`;
  const more = document.createElement("span");
  more.className = "report-popup-more";
  more.textContent = "Details and buttons are in the list.";
  box.append(top, title, place, more);
  return box;
}

// The box that opens when a facility pin is clicked: its name and address only.
// Built with textContent, so a name or address can never be read as HTML.
function facilityBox(f: Place): HTMLElement {
  const box = document.createElement("div");
  const name = document.createElement("strong");
  name.className = "facility-popup-name";
  name.textContent = f.name;
  const address = document.createElement("span");
  address.className = "facility-popup-address";
  address.textContent = f.address?.trim() || "No address given";
  box.append(name, address);
  return box;
}

export default function LiveMap({ reports, places, layers, seenReportIds = NO_SEEN_REPORTS, selectedId, onSelect, compact = false, zoomButtons = true, me = null, locate = 0, reportPopup = false }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, { marker: maplibregl.Marker; dot: HTMLElement }>());
  const onSelectRef = useRef(onSelect);
  const fitted = useRef(false);
  const popupRef = useRef<maplibregl.Popup | null>(null); // the open facility box (one at a time)
  const [ready, setReady] = useState(false);
  const [far, setFar] = useState(false); // zoomed out below ONE_PIN_BELOW_ZOOM: one plain pin instead of all pins
  const onePinRef = useRef<maplibregl.Marker | null>(null);
  const [pulseClock, setPulseClock] = useState(Date.now);
  const nextPulseExpiry = reports.reduce((earliest, report) => {
    if (seenReportIds.has(report.id) || !isOpen(report) || report.status !== "new") return earliest;
    const createdAt = Date.parse(report.created_at);
    if (!Number.isFinite(createdAt)) return earliest;
    const expiresAt = createdAt + PULSE_WINDOW_MS;
    return expiresAt > pulseClock ? Math.min(earliest, expiresAt) : earliest;
  }, Number.POSITIVE_INFINITY);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!Number.isFinite(nextPulseExpiry)) return;
    const timer = window.setTimeout(() => setPulseClock(Date.now()), Math.max(0, nextPulseExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [nextPulseExpiry, pulseClock]);

  useEffect(() => {
    if (!box.current) return;
    const map = new maplibregl.Map({
      container: box.current,
      style: MAP_STYLE,
      center: DEFAULT_CENTER,
      zoom: compact ? 15 : 13,
      interactive: !compact,
      attributionControl: compact ? false : { compact: true },
    });
    if (!compact && zoomButtons) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    mapRef.current = map;
    if (!compact) map.on("zoom", () => setFar(map.getZoom() < ONE_PIN_BELOW_ZOOM));
    setReady(true);
    const pins = markers.current;
    return () => {
      popupRef.current?.remove();
      onePinRef.current?.remove();
      onePinRef.current = null;
      pins.forEach((m) => m.marker.remove());
      pins.clear();
      map.remove();
      mapRef.current = null;
    };
  }, [compact, zoomButtons]);

  // Keep one marker per report and per place. Selecting a card and a pin select each other.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const wanted = new Map<string, { lng: number; lat: number; cls: string; label: string; text: string; id?: number; facility?: Place }>();
    for (const r of reports) {
      if (showReport(r, layers)) {
        wanted.set(`r${r.id}`, {
          lng: r.longitude,
          lat: r.latitude,
          cls: pinClass(r, !seenReportIds.has(r.id), pulseClock) + (r.id === selectedId ? " pin-selected" : ""),
          label: r.category ?? r.kind,
          text: "!",
          id: r.id,
        });
      }
    }
    if (layers.places) {
      for (const p of places) {
        wanted.set(`p${p.id}`, {
          lng: p.longitude,
          lat: p.latitude,
          cls: `pin pin-place pin-place-${p.type}`,
          label: `${p.name} (${FACILITY_NAME[p.type] ?? p.type})`,
          text: FACILITY_LETTER[p.type] ?? "",
          facility: p,
        });
      }
    }
    const pins = markers.current;
    for (const [key, m] of pins) {
      if (!wanted.has(key)) {
        m.marker.remove();
        pins.delete(key);
      }
    }
    for (const [key, w] of wanted) {
      const existing = pins.get(key);
      if (existing) {
        existing.dot.className = w.cls;
        existing.marker.setLngLat([w.lng, w.lat]);
        continue;
      }
      const el = document.createElement("div");
      const dot = document.createElement("span");
      dot.className = w.cls;
      dot.textContent = w.text;
      if (w.facility) dot.dataset.letter = w.text; // the pin shows the letter upright (see .pin-place::after)
      dot.title = w.label;
      el.appendChild(dot);
      if (w.id !== undefined) {
        const id = w.id;
        el.style.cursor = "pointer";
        el.addEventListener("click", () => onSelectRef.current(id));
      }
      if (w.facility) {
        const f = w.facility;
        el.style.cursor = "pointer";
        el.addEventListener("click", (e) => {
          e.stopPropagation(); // keep the map from closing the box at once
          popupRef.current?.remove();
          popupRef.current = new maplibregl.Popup({ className: "facility-popup", offset: 16, maxWidth: "260px", focusAfterOpen: false })
            .setLngLat([f.longitude, f.latitude])
            .setDOMContent(facilityBox(f))
            .addTo(map);
        });
      }
      const marker = new maplibregl.Marker({ element: el }).setLngLat([w.lng, w.lat]).addTo(map);
      pins.set(key, { marker, dot });
    }

    // First time there are pins, show them all.
    if (!fitted.current && !compact) {
      const pts = reports.filter((r) => showReport(r, layers));
      if (pts.length > 0) {
        fitted.current = true;
        const b = new maplibregl.LngLatBounds();
        pts.forEach((r) => b.extend([r.longitude, r.latitude]));
        map.fitBounds(b, { padding: 70, maxZoom: 16, duration: 0 });
      }
    }
  }, [ready, reports, places, layers, selectedId, compact, seenReportIds, pulseClock]);

  // The Admin's own position: one blue dot, shown only on this screen (nothing is sent or kept for it).
  const meMarker = useRef<{ marker: maplibregl.Marker; map: maplibregl.Map } | null>(null);
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
    const map = mapRef.current;
    if (!ready || !map) return;
    if (!me) {
      meMarker.current?.marker.remove();
      meMarker.current = null;
      return;
    }
    // A new map (or none yet): make the arrow on it. Removing the map removes its markers.
    if (!meMarker.current || meMarker.current.map !== map) {
      const arrow = document.createElement("div");
      arrow.className = "me-dot me-arrow";
      arrow.title = "You are here";
      arrow.setAttribute("role", "img");
      arrow.setAttribute("aria-label", "Your location");
      arrow.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5 19.5 20.5 12 15.6 4.5 20.5Z"/></svg>'; // a fixed icon
      meMarker.current = { marker: new maplibregl.Marker({ element: arrow, rotationAlignment: "map" }).setLngLat([me.longitude, me.latitude]).addTo(map), map };
    } else {
      meMarker.current.marker.setLngLat([me.longitude, me.latitude]);
    }
    // It turns the way the Admin is going; north until they move.
    meMarker.current.marker.setRotation(me.heading ?? 0);
  }, [ready, me]);

  // My location button: move to the Admin's position (zoom in a little if the map is far out).
  useEffect(() => {
    const map = mapRef.current;
    const here = meRef.current;
    if (!ready || !map || !locate || !here) return;
    map.easeTo({ center: [here.longitude, here.latitude], zoom: Math.max(map.getZoom(), 15), duration: 500 });
  }, [ready, locate]);

  // Computer: a short box over the selected report's pin. It follows the selection (from the list or the pin),
  // its text is renewed on every poll, and once closed with × it stays closed until another report is chosen.
  const reportPopupRef = useRef<{ id: number; popup: maplibregl.Popup } | null>(null);
  const closedPopupId = useRef<number | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !reportPopup) return;
    const r = selectedId === null ? undefined : reports.find((x) => x.id === selectedId);
    const current = reportPopupRef.current;
    if (!r || !showReport(r, layers) || closedPopupId.current === r.id) {
      if (current) {
        reportPopupRef.current = null;
        current.popup.remove();
      }
      if (!r || closedPopupId.current !== r.id) closedPopupId.current = null;
      return;
    }
    if (current && current.id === r.id && current.popup.isOpen()) {
      current.popup.setLngLat([r.longitude, r.latitude]).setDOMContent(reportBox(r, places));
      return;
    }
    if (current) {
      reportPopupRef.current = null;
      current.popup.remove();
    }
    closedPopupId.current = null; // a new report is chosen: forget an earlier ×
    const popup = new maplibregl.Popup({ className: "facility-popup report-popup", offset: 18, maxWidth: "280px", closeOnClick: false, focusAfterOpen: false })
      .setLngLat([r.longitude, r.latitude])
      .setDOMContent(reportBox(r, places))
      .addTo(map);
    const id = r.id;
    popup.on("close", () => {
      // Closed with × (not replaced by the code above): keep it closed for this report.
      if (reportPopupRef.current?.popup === popup) {
        reportPopupRef.current = null;
        closedPopupId.current = id;
      }
    });
    reportPopupRef.current = { id, popup };
  }, [ready, reportPopup, selectedId, reports, places, layers]);

  // Move to the selected report (or, on the small map, keep it centred).
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || selectedId === null) return;
    const r = reports.find((x) => x.id === selectedId);
    // Zoomed out far, its pin is hidden: zoom in to the city view so it shows.
    const zoom = !compact && map.getZoom() < ONE_PIN_BELOW_ZOOM ? 13 : undefined;
    if (r) map.easeTo({ center: [r.longitude, r.latitude], zoom, duration: compact ? 0 : 400 });
  }, [ready, selectedId, reports, compact]);

  // The one plain pin shown when zoomed out far. It sits at Batangas City (where its name is on the map)
  // and takes the Admin back to the city view, where every pin shows again.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || compact) return;
    const bounds = new maplibregl.LngLatBounds(DEFAULT_CENTER, DEFAULT_CENTER);
    reports.filter((r) => showReport(r, layers)).forEach((r) => bounds.extend([r.longitude, r.latitude]));
    if (layers.places) places.forEach((p) => bounds.extend([p.longitude, p.latitude]));
    let marker = onePinRef.current;
    if (!marker) {
      const el = document.createElement("div");
      el.className = "one-pin";
      el.setAttribute("role", "button");
      el.tabIndex = 0;
      el.title = "Reports and facilities. Click to zoom in.";
      el.setAttribute("aria-label", "Reports and facilities in Batangas City. Zoom in to see them.");
      const dot = document.createElement("span");
      dot.className = "pin pin-place pin-one";
      el.appendChild(dot);
      marker = new maplibregl.Marker({ element: el }).setLngLat(DEFAULT_CENTER).addTo(map); // at Batangas City, where its name is on the map
      onePinRef.current = marker;
    }
    marker.setLngLat(DEFAULT_CENTER);
    const el = marker.getElement();
    const zoomIn = () => {
      const camera = map.cameraForBounds(bounds, { padding: 70 });
      map.easeTo({ center: camera?.center ?? bounds.getCenter(), zoom: Math.max(camera?.zoom ?? 13, ONE_PIN_BELOW_ZOOM + 1), duration: 600 });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        zoomIn();
      }
    };
    el.addEventListener("click", zoomIn);
    el.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("click", zoomIn);
      el.removeEventListener("keydown", onKey);
    };
  }, [ready, compact, reports, places, layers]);

  return <div ref={box} className={compact ? "map map-compact" : "map"} data-far={far} />;
}