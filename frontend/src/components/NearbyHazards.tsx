import { useEffect, useRef, type RefObject } from "react";
import maplibregl from "maplibre-gl";
import type { NearbyHazard } from "../types";
import "./NearbyHazards.css";

type Props = {
  mapRef: RefObject<maplibregl.Map | null>;
  hazards: NearbyHazard[];
  // "area" = pulsing amber circle (Hazards near me closed), "pin" = amber pin with a check mark (open).
  view: "area" | "pin";
  selectedId: number | null;
  onSelect: (id: number) => void;
};

// Draws Verified hazards on the map. It shows nothing itself: it only adds and removes markers.
export function NearbyHazards({ mapRef, hazards, view, selectedId, onSelect }: Props) {
  const markersRef = useRef<Map<number, maplibregl.Marker>>(new Map());
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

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
        el.appendChild(mark);
        const open = () => onSelectRef.current(h.id);
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          open();
        });
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        });
        marker = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([h.longitude, h.latitude]).addTo(map);
        markers.set(h.id, marker);
      }
      const el = marker.getElement();
      el.dataset.status = h.status;
      el.dataset.view = view;
      el.dataset.selected = String(h.id === selectedId);
      const mark = el.querySelector(".hazard-area-mark");
      if (mark) mark.textContent = view === "pin" ? "✓" : "!";
      el.setAttribute("aria-label", `Verified hazard: ${h.category ?? "Hazard"}. Approximate area.`);
      marker.setLngLat([h.longitude, h.latitude]);
    });
  }, [hazards, view, selectedId, mapRef]);

  useEffect(() => {
    const markers = markersRef.current;
    return () => {
      markers.forEach((marker) => marker.remove());
      markers.clear();
    };
  }, []);

  return null;
}
