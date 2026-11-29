import { useEffect, useRef, useState, type RefObject } from "react";
import maplibregl from "maplibre-gl";
import { api } from "../api/client";
import type { NearbyHazard } from "../types";
import { distanceKm } from "./geo";
import "./NearbyHazards.css";

type Props = {
  mapRef: RefObject<maplibregl.Map | null>;
  mapReady: boolean; // true once the map has finished loading
  userPos: { lat: number; lng: number } | null; // the person's location, if they shared it
};

// Ask again every minute (the facility pins refresh at the same pace).
const REFRESH_MS = 60_000;
// When location is off we ask around the middle of the map. Only ask again once the map has
// moved at least this far, so dragging the map a little doesn't send a request every time.
const MOVE_MIN_KM = 0.3;

// The small box that opens when a hazard is tapped. Built with textContent (never innerHTML),
// so whatever text comes from the server is shown as plain text.
function makePopup(h: NearbyHazard): maplibregl.Popup {
  const box = document.createElement("div");
  box.className = "hazard-popup";

  const title = document.createElement("strong");
  title.textContent = h.category ?? "Hazard";
  box.appendChild(title);

  const status = document.createElement("span");
  status.className = "hazard-popup-status";
  status.dataset.status = h.status;
  status.textContent = h.label;
  box.appendChild(status);

  const note = document.createElement("p");
  note.textContent =
    h.status === "verified"
      ? "Checked by an Admin. Approximate area, not the exact spot."
      : "Reported by several people, not checked yet. Approximate area, not the exact spot.";
  box.appendChild(note);

  return new maplibregl.Popup({ offset: 22, closeButton: true, maxWidth: "240px" }).setDOMContent(box);
}

// Draws hazards reported by other people near the person (or near the middle of the map).
// It shows nothing itself: it only adds and removes markers on the map.
export function NearbyHazards({ mapRef, mapReady, userPos }: Props) {
  const [hazards, setHazards] = useState<NearbyHazard[]>([]);
  const markersRef = useRef<Map<number, maplibregl.Marker>>(new Map());
  const lastAskedRef = useRef<{ lat: number; lng: number } | null>(null);

  // 1. Ask the server: now, every minute, and when the map moves far enough (only if location is off).
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    let stillHere = true;

    function ask(force: boolean) {
      if (!map) return;
      const middle = map.getCenter();
      const at = userPos ?? { lat: middle.lat, lng: middle.lng };
      const last = lastAskedRef.current;
      if (!force && last && distanceKm(last.lat, last.lng, at.lat, at.lng) < MOVE_MIN_KM) return;
      lastAskedRef.current = at;
      api
        .getNearbyHazards(at.lat, at.lng)
        .then((list) => {
          // Only hazards an Admin has checked are shown to the public.
          if (stillHere) setHazards(list.filter((h) => h.status === "verified"));
        })
        .catch(() => {
          // Keep the hazards already on the map. Nothing to show: the map still works without them.
        });
    }

    function onMoveEnd() {
      if (!userPos) ask(false); // with location on, hazards stay around the person, not the map
    }

    ask(true);
    map.on("moveend", onMoveEnd);
    const timer = window.setInterval(() => ask(true), REFRESH_MS);
    return () => {
      stillHere = false;
      map.off("moveend", onMoveEnd);
      window.clearInterval(timer);
    };
  }, [mapRef, mapReady, userPos]);

  // 2. Put the hazards on the map: add new ones, update changed ones, remove the ones that are gone.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = markersRef.current;
    const ids = new Set(hazards.map((h) => h.id));

    markers.forEach((marker, id) => {
      if (!ids.has(id)) {
        marker.remove();
        markers.delete(id);
      }
    });

    hazards.forEach((h) => {
      let marker = markers.get(h.id);
      if (!marker) {
        const el = document.createElement("div");
        el.className = "hazard-area";
        el.setAttribute("role", "button");
        el.tabIndex = 0;
        const mark = document.createElement("span");
        mark.className = "hazard-area-mark";
        mark.setAttribute("aria-hidden", "true");
        mark.textContent = "!";
        el.appendChild(mark);

        const created = new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([h.longitude, h.latitude])
          .addTo(map);
        // Keyboard: Enter or Space opens the same box as a tap.
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            created.togglePopup();
          }
        });
        markers.set(h.id, created);
        marker = created;
      }
      const el = marker.getElement();
      el.dataset.status = h.status; // both amber; verified is stronger and pulses faster (see the CSS file)
      // The symbol also differs, so the two can be told apart without color: "?" = not checked yet, "!" = checked.
      const mark = el.querySelector(".hazard-area-mark");
      if (mark) mark.textContent = h.status === "verified" ? "!" : "?";
      el.setAttribute("aria-label", `${h.label} hazard: ${h.category ?? "Hazard"}. Approximate area.`);
      marker.setLngLat([h.longitude, h.latitude]);
      marker.setPopup(makePopup(h));
    });
  }, [hazards, mapRef]);

  // 3. When the map page closes, take every hazard marker off the map.
  useEffect(() => {
    const markers = markersRef.current;
    return () => {
      markers.forEach((marker) => marker.remove());
      markers.clear();
    };
  }, []);

  return null;
}