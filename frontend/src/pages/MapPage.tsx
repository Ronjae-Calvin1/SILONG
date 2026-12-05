import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { api, ApiError } from "../api/client";
import type { Facility, FacilityStatus, FacilityType, MyReportItem, NearbyHazard } from "../types";
import { TopBar } from "../components/TopBar";
import { ActionRail } from "../components/ActionRail";
import { WeatherStrip } from "../components/WeatherStrip";
import { MapLegend } from "../components/MapLegend";
import { AlertsSheet } from "../components/AlertsSheet";
import { useWeather } from "../components/useWeather";
import { IncidentPanel, type ReportPreset } from "../components/IncidentPanel";
import { EmergencyHotlines } from "../components/EmergencyHotlines";
import { AskSiloPanel } from "../components/AskSiloPanel";
import { FacilityPanel } from "../components/FacilityPanel";
import { SearchBar } from "../components/SearchBar";
import { FilterChips } from "../components/FilterChips";
import { matchesFilter, type FilterId } from "../components/facilityFilter";
import { AddEvacCenter } from "../components/AddEvacCenter";
import { StatusForm } from "../components/StatusForm";
import { HamburgerMenu } from "../components/HamburgerMenu";
import type { MenuPage } from "../components/MenuPages";
import { loadHidden, saveHidden, toHiddenCenter, type HiddenCenter } from "../components/hiddenCenters";
import { rememberMyPlace } from "../components/myActivity";
import { facilityKindLabel, statusKey, withNewStatus } from "../components/statusInfo";
import { pinIconSvg } from "../components/pinIcons";
import { FacilityList } from "../components/FacilityList";
import { MapControls, PhoneLocateButton } from "../components/MapControls";
import { NearbyHazards } from "../components/NearbyHazards";
import { useNearbyHazards, type Point } from "../components/useNearbyHazards";
import { useMyMapReports } from "../components/useMyReports";
import { MyReportPins } from "../components/MyReportPins";
import { useLiveLocation } from "../components/useLiveLocation";
import { NearMeCircle } from "../components/NearMeCircle";
import { HazardsNearMe } from "../components/HazardsNearMe";
import { HazardCard, MyReportCard } from "../components/MapCards";
import { ReportPointPicker } from "../components/ReportPointPicker";
import { distanceKm, formatCoords, formatDistance, nearestFacility } from "../components/geo";
import "../components/MapPins.css";
import "./MapPage.css";
import "./MapDesktop.css";

// Base map (vector). Put your MapTiler key and your custom map ID in
// frontend/.env (see .env.example):
//   VITE_MAPTILER_KEY=your_key
//   VITE_MAPTILER_STYLE=your-custom-map-id   (or streets-v2)
// Without a key, the map falls back to plain OpenStreetMap tiles.
const MAPTILER_KEY = import.meta.env.VITE_MAPTILER_KEY as string | undefined;
const MAPTILER_STYLE = (import.meta.env.VITE_MAPTILER_STYLE as string | undefined) ?? "streets-v2";

const FALLBACK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    },
  },
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};

const MAP_STYLE: string | maplibregl.StyleSpecification = MAPTILER_KEY
  ? `https://api.maptiler.com/maps/${MAPTILER_STYLE}/style.json?key=${MAPTILER_KEY}`
  : FALLBACK_STYLE;

const MAX_ZOOM = 22;

// Batangas City (longitude, latitude)
const DEFAULT_CENTER: [number, number] = [121.0583, 13.7565];
// Zoomed out further than this (the whole province or Luzon in view), every pin on the map is replaced by
// one plain pin, because they are too close together to tell apart. Tapping it zooms back in.
const ONE_PIN_BELOW_ZOOM = 11;

// How often the page re-checks the server for new status updates (also keeps
// "May be outdated" honest while the page stays open).
const REFRESH_MS = 60_000;

// Hazards near me range (the server's NEAR_ME_KM).
const NEAR_ME_KM = 1;

// Letter shown inside each pin so the facility type stays visible next to the status color.
const TYPE_LETTER: Record<FacilityType, string> = { hospital: "H", clinic: "C", evacuation_center: "E" };

// One pin on the map: the MapLibre marker plus the element we restyle in place.
interface Pin {
  marker: maplibregl.Marker;
  el: HTMLDivElement;
}

const NO_HAZARDS: NearbyHazard[] = [];

export function MapPage() {
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [error, setError] = useState<string | null>(null); // Is the "Submit Incident report" panel open? (starts closed)
  const [incidentOpen, setIncidentOpen] = useState(false); // How tall the sheet is right now, so the round buttons can ride above it.
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false); // Ask Silo panel (right side on desktop, bottom sheet on phones)
  const [sheetH, setSheetH] = useState(0); // Pin that is open in the details panel, and whether its update form is open.
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false); // True when the form was opened from "Set capacity" (capacity field first).
  const [focusCapacity, setFocusCapacity] = useState(false); // Top-bar menu: Map, My reports, My suggested places, Hidden on this phone, About, FAQs, Support.
  const [menuPage, setMenuPage] = useState<MenuPage | null>(null); // which page the menu shows (null = the menu list itself)
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuMounted, setMenuMounted] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const [hidden, setHidden] = useState<HiddenCenter[]>(loadHidden); // "notice" is for messages from the server that change what the person typed (longer, orange).
  const [toast, setToast] = useState<{ text: string; kind: "ok" | "notice" } | null>(null); // True while someone is adding an evacuation center (placing the pin or filling in the form).
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<FilterId>("all"); // Counters that tell AddEvacCenter / AlertsSheet "start now" (see the rail).
  const [addRequest, setAddRequest] = useState(0);
  const [alertsRequest, setAlertsRequest] = useState(0);
  const [alertsCloseRequest, setAlertsCloseRequest] = useState(0);
  // Weather from the server, shared by the weather strip and the Weather tab.
  const { weather, refreshWeather } = useWeather();
  const mapDiv = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pinsRef = useRef<Map<number, Pin>>(new Map());
  const menuCloseTimer = useRef<number | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  // True once the map has finished loading (NearbyHazards waits for it before drawing).
  const [mapReady, setMapReady] = useState(false);
  const [far, setFar] = useState(false); // zoomed out below ONE_PIN_BELOW_ZOOM: one plain pin instead of all pins
  const onePinRef = useRef<maplibregl.Marker | null>(null);
  const lastSaveAt = useRef(0);

  useEffect(() => () => {
    if (menuCloseTimer.current !== null) window.clearTimeout(menuCloseTimer.current);
  }, []);
  const hadSelection = useRef(false);
  const toastTimer = useRef<number | undefined>(undefined);

  // Report spot on the main map ("Pick on map" / "My GPS location"), and the form's type for the pin colour.
  const [reportPoint, setReportPoint] = useState<Point | null>(null);
  const [reportPicking, setReportPicking] = useState(false);
  const [reportMode, setReportMode] = useState<"help" | "hazard">("hazard");
  const [reportPreset, setReportPreset] = useState<ReportPreset | null>(null);
  // Hazards near me (closed at first) and the card of a tapped hazard or own report.
  const [nearOpen, setNearOpen] = useState(false);
  const [nearFallback, setNearFallback] = useState<Point | null>(null); // middle of the map when it was turned on (used if location is off)
  const [card, setCard] = useState<{ kind: "hazard" | "mine"; id: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const { reports: myReports, refresh: refreshMyReports } = useMyMapReports();
  const { state: nearby, origin: nearOrigin } = useNearbyHazards(mapRef, mapReady, userPos);
  const nearHazards = nearby.kind === "ready" ? nearby.hazards : NO_HAZARDS;

  // One pin per hazard: a hazard this phone reported is drawn by MyReportPins only, never as a public pin as well.
  const mineHazardIds = useMemo(() => {
    const ids = new Set<number>();
    myReports.forEach((r) => {
      if (r.hazard_id !== null) ids.add(r.hazard_id);
    });
    return ids;
  }, [myReports]);
  const otherHazards = useMemo(() => nearHazards.filter((h) => !mineHazardIds.has(h.id)), [nearHazards, mineHazardIds]);
  // Hazards near me on: only hazards within 1 km of where the person is (or of the middle of the map if location is off).
  // Off: all Verified hazards the server sent.
  const nearCenter = nearOpen ? (userPos ?? nearFallback) : null;
  const inRange = useCallback(
    (h: NearbyHazard) => !nearCenter || distanceKm(nearCenter.lat, nearCenter.lng, h.latitude, h.longitude) <= NEAR_ME_KM,
    [nearCenter],
  );
  const shownHazards = useMemo(() => otherHazards.filter(inRange), [otherHazards, inRange]);
  const nearCount = useMemo(() => nearHazards.filter(inRange).length, [nearHazards, inRange]);
  const hazardOf = useCallback(
    (r: MyReportItem) => (r.hazard_id === null ? null : (nearHazards.find((h) => h.id === r.hazard_id) ?? null)),
    [nearHazards],
  );
  const approxSpot = useCallback(
    (r: MyReportItem) => {
      const h = hazardOf(r);
      return h ? { lat: h.latitude, lng: h.longitude } : null;
    },
    [hazardOf],
  );

  // Both lists are asked every minute; ask for the reports again each time the nearby answer changes,
  // so a hazard that just became yours does not show twice.
  useEffect(() => {
    if (nearby.kind === "ready") refreshMyReports();
  }, [nearby, refreshMyReports]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    api
      .getFacilities()
      .then(setFacilities)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, []);

  // Pick up other people's updates. A failed refresh is ignored (the pins we
  // already have stay on screen), and a response that was requested before the
  // user's own save is dropped so it cannot overwrite the fresh status.
  useEffect(() => {
    const id = window.setInterval(() => {
      const startedAt = Date.now();
      api
        .getFacilities()
        .then((list) => {
          if (startedAt >= lastSaveAt.current) setFacilities(list);
        })
        .catch(() => {});
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Create the map once.
  // The "Hazards near me" button: turning it on also asks where the person is (the map moves there if allowed).
  function toggleNear() {
    if (!nearOpen) {
      const middle = mapRef.current?.getCenter();
      setNearFallback(middle ? { lat: middle.lat, lng: middle.lng } : null);
      if (!userPos) locateMe(true);
    }
    setNearOpen((o) => !o);
  }

  const nearButton = (placement: "desktop" | "phone") => (
    <HazardsNearMe
      placement={placement}
      open={nearOpen}
      onToggle={toggleNear}
      count={nearby.kind === "ready" ? nearCount : null}
      failed={nearby.kind === "error"}
      hasUserLocation={userPos !== null}
      locating={locating}
    />
  );

  // Ask the browser where the user is. Used by the ◎ button and the "nearest first" list.
  function locateMe(moveMap: boolean) {
    if (!("geolocation" in navigator)) {
      showToast("This browser cannot share your location.", "notice", 4000);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(p);
        if (moveMap && mapRef.current) {
          mapRef.current.easeTo({
            center: [p.lng, p.lat],
            zoom: Math.max(mapRef.current.getZoom(), 14),
            duration: 600,
          });
        }
      },
      () => {
        setLocating(false);
        if (moveMap) showToast("Could not get your location. Check that location is allowed for this site.", "notice", 5000);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  // If the person already allowed location before, use it quietly (no pop-up on page load).
  useEffect(() => {
    if (!("permissions" in navigator) || !("geolocation" in navigator)) return;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((r) => {
        if (r.state === "granted") locateMe(false);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After the first position, the location arrow follows the phone by itself (see useLiveLocation)
  // and turns the way the user is going. The map does not move.
  const [heading, setHeading] = useState<number | null>(null);
  useLiveLocation(userPos !== null, userPos, (p) => {
    setUserPos({ lat: p.lat, lng: p.lng });
    if (p.heading !== null) setHeading(p.heading);
  });

  // The location arrow for the user's position. It points north until the user moves.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userPos) return;
    if (!userMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "user-arrow";
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", "Your location");
      el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5 19.5 20.5 12 15.6 4.5 20.5Z"/></svg>'; // a fixed icon, nothing from the user
      userMarkerRef.current = new maplibregl.Marker({ element: el, rotationAlignment: "map" }).setLngLat([userPos.lng, userPos.lat]).addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userPos.lng, userPos.lat]);
    }
    userMarkerRef.current.setRotation(heading ?? 0);
  }, [userPos, heading]);

  useEffect(() => {
    if (!mapDiv.current) return;
    const map = new maplibregl.Map({
      container: mapDiv.current,
      style: MAP_STYLE,
      center: DEFAULT_CENTER,
      zoom: 13,
      maxZoom: MAX_ZOOM,
    });
    mapRef.current = map;
    map.on("load", () => setMapReady(true));
    map.on("zoom", () => setFar(map.getZoom() < ONE_PIN_BELOW_ZOOM));
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Centers hidden on this phone are left out of the pins, the search and the list.
  const hiddenIds = new Set(hidden.map((h) => h.id));
  const visible = facilities.filter((f) => !hiddenIds.has(f.id));
  const shown = visible.filter((f) => matchesFilter(f, filter));

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const pins = pinsRef.current;
    const ids = new Set(shown.map((f) => f.id));
    pins.forEach((pin, id) => {
      if (!ids.has(id)) {
        pin.marker.remove();
        pins.delete(id);
      }
    });
    shown.forEach((f) => {
      let pin = pins.get(f.id);
      if (!pin) {
        const el = document.createElement("div");
        el.className = "pin facility-pin";
        el.setAttribute("role", "button");
        el.tabIndex = 0;
        el.setAttribute("aria-label", f.name);

        const body = document.createElement("div");
        body.className = "pin-body";
        const icon = document.createElement("span");
        icon.className = "pin-icon";
        icon.innerHTML = pinIconSvg(f); // fixed icon strings only, no user text
        body.appendChild(icon);
        el.appendChild(body);

        const badge = document.createElement("span");
        badge.className = "pin-badge";
        badge.setAttribute("aria-hidden", "true");
        badge.textContent = TYPE_LETTER[f.type];
        el.appendChild(badge);

        const open = () => {
          setAlertsCloseRequest((n) => n + 1);
          setCard(null);
          setSelectedId(f.id);
          setFormOpen(false);
          dismissMenu();
        };

        el.addEventListener("click", open);
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        });

        const marker = new maplibregl.Marker({ element: el, anchor: "center"})
          .setLngLat([f.longitude, f.latitude])
          .addTo(map);
        pin = { marker, el };
        pins.set(f.id, pin);
      }
      pin.el.dataset.status = statusKey(f); // open | almost_full | busy | full | closed | unknown
      pin.el.dataset.outdated = String(!!f.status?.is_outdated);
      pin.el.dataset.source = f.source; // "user" gets a small ring (added through the app)
      pin.el.dataset.type = f.type; // hospital | clinic | evacuation_center: colours the letter badge
      pin.el.dataset.approval = f.approval_status === "pending" ? "pending" : "approved"; // pending: dashed blue, only this phone sees it
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facilities, filter, hidden]); // "hidden": hiding or unhiding a center updates the pins right away

  // Highlight the selected pin.
  useEffect(() => {
    pinsRef.current.forEach((pin, id) => {
      pin.el.dataset.selected = String(id === selectedId);
    });
  }, [selectedId, facilities, filter]);

    // If a place gets opened (pin tap or search result), the hotlines panel steps aside.
   // If a place gets opened (pin tap or search result), the other panels step aside.
  useEffect(() => {
    if (selectedId === null) return;
    setEmergencyOpen(false);
    setIncidentOpen(false);
    setAskOpen(false);
    setAlertsCloseRequest((n) => n + 1);
  }, [selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const desktop = window.matchMedia("(min-width: 1024px)").matches;
    const f = facilities.find((x) => x.id === selectedId);
    if (f) {
      hadSelection.current = true;
      map.easeTo({
        center: [f.longitude, f.latitude],
        padding: desktop
          ? { top: 0, left: 0, right: 430, bottom: 0 }
          : { top: 0, left: 0, right: 0, bottom: Math.min(320, window.innerHeight * 0.5) },
        duration: 300,
      });
    } else if (hadSelection.current) {
      hadSelection.current = false;
      map.easeTo({ padding: { top: 0, left: 0, right: 0, bottom: 0 }, duration: 300 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const selected = facilities.find((f) => f.id === selectedId) ?? null;

  // Closes every pop-up except the one you name. Each trigger calls this first,
  // then opens its own panel, so only one panel is ever open at a time.
  function closeOtherPanels(keep?: "emergency" | "incident" | "alerts" | "ask") {
    if (keep !== "emergency") setEmergencyOpen(false);
    if (keep !== "incident") setIncidentOpen(false);
    if (keep !== "ask") setAskOpen(false);
    if (keep !== "alerts") setAlertsCloseRequest((n) => n + 1);
    if (keep !== "incident") setReportPicking(false);
    setCard(null);
    setSelectedId(null);
    setFormOpen(false);
    dismissMenu();
  }

  function clearMenuCloseTimer() {
    if (menuCloseTimer.current !== null) {
      window.clearTimeout(menuCloseTimer.current);
      menuCloseTimer.current = null;
    }
  }

  function finishMenuClose() {
    clearMenuCloseTimer();
    setMenuMounted(false);
    setMenuClosing(false);
    setMenuPage(null);
  }

  function dismissMenu() {
    clearMenuCloseTimer();
    setMenuOpen(false);
    setMenuMounted(false);
    setMenuClosing(false);
    setMenuPage(null);
  }

  function openMenu() {
    clearMenuCloseTimer();
    setMenuPage(null);
    setMenuClosing(false);
    setMenuMounted(true);
    setMenuOpen(true);
  }

  function closeMenu() {
    setMenuOpen(false);
    if (!menuMounted) {
      setMenuPage(null);
      return;
    }

    const shouldAnimate =
      window.matchMedia("(max-width: 1023px)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!shouldAnimate) {
      finishMenuClose();
      return;
    }

    setMenuClosing(true);
    clearMenuCloseTimer();
    menuCloseTimer.current = window.setTimeout(finishMenuClose, 200);
  }

  function showToast(text: string, kind: "ok" | "notice" = "ok", ms = 3000) {
    setToast({ text, kind });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  }

  function handleSaved(facilityId: number, saved: FacilityStatus) {
    const { message, ...status } = saved;
    lastSaveAt.current = Date.now();
    setFacilities((list) => list.map((f) => (f.id === facilityId ? withNewStatus(f, status) : f)));
    setFormOpen(false);
    if (message) showToast(message, "notice", 8000);
    else showToast("Status updated. Thank you!");
  }

  // Adding starts: close the details panel and the menu. Adding ends: nothing to undo.
  function handleAddActive(active: boolean) {
    setAdding(active);
    if (active) {
      setAlertsCloseRequest((n) => n + 1);
      setCard(null);
      setSelectedId(null);
      setFormOpen(false);
      dismissMenu();
    }
  }

  // The server saved a new evacuation center: show its pin right away and open its details.
  // (lastSaveAt makes a refresh that was already on its way not wipe it out.)
  function handleAdded(facility: Facility) {
    lastSaveAt.current = Date.now();
    setFacilities((list) => (list.some((f) => f.id === facility.id) ? list : [...list, facility]));
    setSelectedId(facility.id);
    showToast("Evacuation center added. It is waiting for approval by an Admin, and only this phone can see it for now.", "notice", 8000);
    if (facility.type === "evacuation_center") {
      rememberMyPlace({ id: facility.id, name: facility.name, kind: facilityKindLabel(facility), savedAt: new Date().toISOString() });
    }
  }

  // "Hide on this phone": the pin disappears from this phone only. Nothing is sent to the server.
  function handleHide(facility: Facility) {
    const entry = toHiddenCenter(facility);
    if (!entry) return; // only evacuation centers can be hidden
    const next = [...hidden.filter((h) => h.id !== entry.id), entry];
    setHidden(next);
    setSelectedId(null);
    setFormOpen(false);
    if (saveHidden(next)) showToast("Hidden on this phone. You can show it again from the menu.");
    else showToast("Hidden for now, but this browser could not save it, so it will show again after a reload.", "notice", 6000);
  }

  // "Unhide" in the menu: the pin comes back on the map right away. Only the chosen center changes.
  function handleUnhide(id: number) {
    const next = hidden.filter((h) => h.id !== id);
    setHidden(next);
    if (saveHidden(next)) showToast("Center shown on the map again.");
    else showToast("Center shown again, but this browser could not save the change.", "notice", 6000);
  }

  // A search result was tapped: open that place's details. The effect that
  // watches selectedId already moves the map to it.
  function handleSearchSelect(facility: Facility) {
    setAlertsCloseRequest((n) => n + 1);
    if (!matchesFilter(facility, filter)) setFilter("all"); // make sure its pin is visible
    setCard(null);
    setSelectedId(facility.id);
    setFormOpen(false);
    dismissMenu();
  }

  // The same actions are reachable from more than one place (top bar, bottom row, weather strip),
  // so each one lives here once.
  function toggleEmergency() {
    closeOtherPanels("emergency");
    setEmergencyOpen((open) => !open); // tap once = open, tap again = close
  }

  function openAlerts() {
    closeOtherPanels("alerts");
    setAlertsRequest((n) => n + 1);
  }

  // The Alerts sheet is open whenever its height is above 0. Tap the weather strip again to close it.
  function toggleAlerts() {
    if (sheetH > 0) {
      setAlertsCloseRequest((n) => n + 1);
      return;
    }
    openAlerts();
  }

  // Report button: tap once = open, tap again = close.
  function toggleIncident() {
    if (incidentOpen) {
      setIncidentOpen(false);
      setReportPicking(false);
      return;
    }
    closeOtherPanels("incident");
    setIncidentOpen(true);
  }

  // A hazard or own report was tapped (on the map or in the Hazards near me list): open its card.
  function openCard(kind: "hazard" | "mine", id: number) {
    const mine = kind === "mine" ? myReports.find((r) => r.id === id) : undefined;
    const spot = mine ? (approxSpot(mine) ?? { lat: mine.latitude, lng: mine.longitude }) : null;
    const hazard = kind === "hazard" ? nearHazards.find((h) => h.id === id) : undefined;
    const item = hazard ? { latitude: hazard.latitude, longitude: hazard.longitude } : spot ? { latitude: spot.lat, longitude: spot.lng } : null;
    closeOtherPanels();
    setCard({ kind, id });
    if (item && mapRef.current) {
      const desktop = window.matchMedia("(min-width: 1024px)").matches;
      mapRef.current.easeTo({
        center: [item.longitude, item.latitude],
        zoom: Math.max(mapRef.current.getZoom(), 15),
        padding: desktop
          ? { top: 0, left: 0, right: 380, bottom: 0 }
          : { top: 220, left: 0, right: 0, bottom: Math.min(320, window.innerHeight * 0.45) },
        duration: 400,
      });
    }
  }
  const selectHazard = (id: number) => openCard("hazard", id);
  const selectMine = (id: number) => openCard("mine", id);

  // Cancel one of my own New reports. The pin leaves the map once the list refreshes.
  async function handleCancel(id: number) {
    try {
      const done = await api.cancelReport(id);
      setCard(null);
      refreshMyReports();
      showToast(done.message, "ok", 4000);
    } catch (e) {
      const text = e instanceof ApiError ? e.detail : "Could not cancel. Check your connection and try again.";
      showToast(text, "notice", 6000);
      // 409 or 404 means the status moved; read the list again.
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) refreshMyReports();
    }
  }

  // "It is gone": only asks an Admin to look again. The hazard stays on the map. The position is not kept.
  async function handleGone(h: NearbyHazard) {
    if (!userPos) {
      showToast("Turn on location to say a hazard is gone.", "notice", 4000);
      return;
    }
    try {
      await api.markHazardGone(h.id, userPos.lat, userPos.lng);
      showToast("Thanks. An Admin will check this again.", "ok", 4000);
    } catch (e) {
      const text = e instanceof ApiError ? e.detail : "Could not send. Check your connection and try again.";
      showToast(text, "notice", 6000);
    }
  }

  // "I see this too": a hazard report with the same category, starting at the hazard's approximate spot.
  function handleSeeToo(h: NearbyHazard) {
    closeOtherPanels("incident");
    setReportPreset({ key: Date.now(), category: h.category ?? "Other" });
    setReportPoint({ lat: h.latitude, lng: h.longitude });
    setIncidentOpen(true);
  }

  const handleReportPoint = useCallback((p: Point | null, moveMap?: boolean) => {
    setReportPoint(p);
    if (p && moveMap && mapRef.current) {
      mapRef.current.easeTo({ center: [p.lng, p.lat], zoom: Math.max(mapRef.current.getZoom(), 16), duration: 600 });
    }
  }, []);
  const stopPicking = useCallback(() => setReportPicking(false), []);

  const nearest = reportPoint ? nearestFacility(facilities, reportPoint.lat, reportPoint.lng) : null;
  const placeLine = reportPoint
    ? `${nearest ? `Near ${nearest.name} (${formatDistance(nearest.km)}) · ` : ""}${formatCoords(reportPoint.lat, reportPoint.lng)}`
    : null;

  // A hazard card turns into your own card as soon as the hazard is yours (no "I see this too" on your own hazard).
  const cardMine =
    card?.kind === "mine"
      ? (myReports.find((r) => r.id === card.id) ?? null)
      : card?.kind === "hazard"
        ? (myReports.find((r) => r.hazard_id === card.id) ?? null)
        : null;
  const cardHazard = card?.kind === "hazard" && !cardMine ? (nearHazards.find((h) => h.id === card.id) ?? null) : null;
  const busy = adding || reportPicking;

  // The chatbot is not built yet, so this opens a small "coming soon" panel
  // (same drawer / bottom sheet as the other panels) instead of doing nothing.
  function toggleAsk() {
    closeOtherPanels("ask");
    setAskOpen((open) => !open);
  }

  // The one plain pin shown when zoomed out far (see ONE_PIN_BELOW_ZOOM). It sits in the middle of the
  // facilities and takes the user back to the city view, where every pin shows again.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const bounds = new maplibregl.LngLatBounds(DEFAULT_CENTER, DEFAULT_CENTER);
    facilities.forEach((f) => bounds.extend([f.longitude, f.latitude]));
    let marker = onePinRef.current;
    if (!marker) {
      const el = document.createElement("div");
      el.className = "pin facility-pin one-pin";
      el.setAttribute("role", "button");
      el.tabIndex = 0;
      el.setAttribute("aria-label", "Facilities and reports in Batangas City. Zoom in to see them.");
      const body = document.createElement("div");
      body.className = "pin-body";
      el.appendChild(body);
      marker = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat(DEFAULT_CENTER).addTo(map); 
      onePinRef.current = marker;
    }
    const center = new maplibregl.LngLat(...DEFAULT_CENTER); // the one pin always sits at Batangas City
    marker.setLngLat(center);
    const el = marker.getElement();
    const zoomIn = () => {
      const camera = map.cameraForBounds(bounds, { padding: 80 });
      map.easeTo({ center: camera?.center ?? center, zoom: Math.max(camera?.zoom ?? 13, ONE_PIN_BELOW_ZOOM + 1), duration: 700 });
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
  }, [facilities, mapReady]);

  useEffect(
    () => () => {
      onePinRef.current?.remove();
      onePinRef.current = null;
    },
    [],
  );

  return (
    <div
      className="map-screen"
      data-far={far}
      data-adding={busy}
      data-picking={reportPicking}
      data-card={card !== null}
      // Desktop only (CSS): a right-hand panel is open, so the map and its controls make room for it.
      data-drawer={emergencyOpen || incidentOpen || askOpen || busy || sheetH > 0}
      style={{ "--sheet-h": `${sheetH}px` } as CSSProperties}
    >
     <div ref={mapDiv} className="map-canvas" />

      <TopBar
        menuOpen={menuOpen}
        onMenuClick={() => {
          if (menuOpen && menuPage === null) {
            closeMenu();
          } else {
            closeOtherPanels();
            openMenu();
          }
        }}
      />
      
      {!busy && (
        <MapControls
          onZoomIn={() => mapRef.current?.zoomIn()}
          onZoomOut={() => mapRef.current?.zoomOut()}
          onLocate={() => locateMe(true)}
          locating={locating}
        >
          {nearButton("desktop")}
        </MapControls>
      )}

      {!busy && (
        <div className="map-controls">
          {/* Desktop side card only. On phones the title is read by screen readers and the text is hidden. */}
          <div className="map-intro">
            <h1 className="map-intro-title">Find a safe place</h1>
            <p className="map-intro-text">
              Hospitals, clinics and evacuation centers in Batangas City, with the latest reported space and availability.
            </p>
          </div>
          <SearchBar facilities={visible} onSelect={handleSearchSelect} />
          <FilterChips value={filter} onChange={setFilter} />
          <PhoneLocateButton onLocate={() => locateMe(true)} locating={locating} />
          {nearButton("phone")}
          <div className="map-side-extra">
            <FacilityList
              facilities={shown}
              origin={userPos ?? { lat: DEFAULT_CENTER[1], lng: DEFAULT_CENTER[0] }}
              hasUserLocation={userPos !== null}
              selectedId={selectedId}
              onSelect={handleSearchSelect}
            />
            <p className="map-note">Official advisories from PAGASA, NDRRMC and the city come first.</p>
          </div>
        </div>
      )}

      {menuMounted && !busy && (
        <HamburgerMenu
          hidden={hidden}
          onUnhide={handleUnhide}
          page={menuPage}
          onPage={setMenuPage}
          onClose={closeMenu}
          onReportsChanged={refreshMyReports}
          closing={menuClosing}
        />
      )}

      {error && <p className="map-message">Error: {error}</p>}
      {!error && facilities.length > 0 && shown.length === 0 && (
        <p className="map-message">None found in our data. Ask your local DRRMO or call 911.</p>
        )}
        
      {!busy && (
        <div className="dock">
          <MapLegend />
          <WeatherStrip
            onOpen={toggleAlerts}
            open={sheetH > 0}
            headline={weather.kind === "ready" ? weather.weather.strip.headline : undefined}
            detail={weather.kind === "ready" ? weather.weather.strip.detail : undefined}
          />
          <ActionRail
            onOpenEmergency={toggleEmergency}
            onOpenIncident={toggleIncident}
            onOpenBot={toggleAsk}
            emergencyOpen={emergencyOpen}
            incidentOpen={incidentOpen}
            askOpen={askOpen}
            onAddCenter={() => {
              closeOtherPanels();
              setAddRequest((n) => n + 1);
            }}
          />
        </div>
      )}

      <AddEvacCenter mapRef={mapRef} onActiveChange={handleAddActive} onAdded={handleAdded} startRequest={addRequest} />

      <NearbyHazards
        mapRef={mapRef}
        hazards={shownHazards}
        view="area"
        selectedId={card?.kind === "hazard" ? card.id : null}
        onSelect={selectHazard}
      />
      <NearMeCircle mapRef={mapRef} mapReady={mapReady} center={nearCenter} km={NEAR_ME_KM} />
      <MyReportPins
        mapRef={mapRef}
        reports={myReports}
        approxSpot={approxSpot}
        selectedId={cardMine ? cardMine.id : null}
        onSelect={selectMine}
      />
      <ReportPointPicker
        mapRef={mapRef}
        showPin={incidentOpen}
        picking={reportPicking}
        kind={reportMode}
        point={reportPoint}
        placeLine={placeLine}
        onPoint={handleReportPoint}
        onDone={stopPicking}
      />

      {cardHazard && !busy && (
        <HazardCard
          key={`hazard-${cardHazard.id}`}
          hazard={cardHazard}
          origin={nearOrigin}
          hasUserLocation={userPos !== null}
          facilities={facilities}
          now={now}
          onClose={() => setCard(null)}
          onSeeToo={handleSeeToo}
          onGone={handleGone}
        />
      )}
      {cardMine && !busy && (
        <MyReportCard
          key={`mine-${cardMine.id}`}
          report={cardMine}
          hazard={hazardOf(cardMine)}
          origin={nearOrigin}
          hasUserLocation={userPos !== null}
          facilities={facilities}
          now={now}
          onClose={() => setCard(null)}
          onCancel={handleCancel}
        />
      )}

      <AlertsSheet
        onHeightChange={setSheetH}
        openRequest={alertsRequest}
        closeRequest={alertsCloseRequest}
        weather={weather}
        onRefreshWeather={refreshWeather}
      />

      <IncidentPanel
        open={incidentOpen && !reportPicking}
        onClose={() => {
          setIncidentOpen(false);
          setReportPicking(false);
        }}
        point={reportPoint}
        placeLine={placeLine}
        onPoint={handleReportPoint}
        onPickOnMap={() => setReportPicking(true)}
        onModeChange={setReportMode}
        preset={reportPreset}
        onSent={refreshMyReports}
      />
      
      <EmergencyHotlines open={emergencyOpen} facilities={facilities} onClose={() => setEmergencyOpen(false)} />

      <AskSiloPanel open={askOpen} onClose={() => setAskOpen(false)} />

      {selected && !adding && (
        <FacilityPanel
          key={selected.id}
          facility={selected}
          onClose={() => {
            setSelectedId(null);
            setFormOpen(false);
          }}
          onUpdateStatus={() => {
            setFocusCapacity(false);
            setFormOpen(true);
          }}
          onSetCapacity={() => {
            setFocusCapacity(true);
            setFormOpen(true);
          }}
          onHide={handleHide}
        />
      )}

      {selected && formOpen && (
        <StatusForm
          key={`status-form-${selected.id}`}
          facility={selected}
          focusCapacity={focusCapacity}
          onClose={() => setFormOpen(false)}
          onSaved={handleSaved}
        />
      )}

      {toast && (
        <div className="status-toast" data-kind={toast.kind} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}