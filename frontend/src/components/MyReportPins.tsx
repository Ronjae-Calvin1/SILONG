import { useEffect, useRef, type RefObject } from "react";
import maplibregl from "maplibre-gl";
import type { MyReportItem } from "../types";

type Props = {
  mapRef: RefObject<maplibregl.Map | null>;
  reports: MyReportItem[]; // open reports of this phone only
  selectedId: number | null;
  onSelect: (id: number) => void;
};

// This phone's own open reports, at the spot it sent. Only this phone sees them.
export function MyReportPins({ mapRef, reports, selectedId, onSelect }: Props) {
  const markersRef = useRef<Map<number, maplibregl.Marker>>(new Map());
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = markersRef.current;
    const ids = new Set(reports.map((r) => r.id));
    markers.forEach((marker, id) => {
      if (!ids.has(id)) {
        marker.remove();
        markers.delete(id);
      }
    });

    reports.forEach((r) => {
      let marker = markers.get(r.id);
      if (!marker) {
        const el = document.createElement("div");
        el.className = "my-report-pin";
        el.setAttribute("role", "button");
        el.tabIndex = 0;
        const dot = document.createElement("span");
        dot.className = "my-report-dot";
        dot.setAttribute("aria-hidden", "true");
        el.appendChild(dot);
        const tag = document.createElement("span");
        tag.className = "my-report-tag";
        tag.setAttribute("aria-hidden", "true");
        tag.textContent = "You";
        el.appendChild(tag);
        const open = () => onSelectRef.current(r.id);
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
        marker = new maplibregl.Marker({ element: el, anchor: "top", offset: [0, -15] })
          .setLngLat([r.longitude, r.latitude])
          .addTo(map);
        markers.set(r.id, marker);
      }
      const el = marker.getElement();
      el.dataset.kind = r.kind;
      el.dataset.selected = String(r.id === selectedId);
      const dot = el.querySelector(".my-report-dot");
      if (dot) dot.textContent = r.kind === "help" ? "!" : "";
      el.setAttribute(
        "aria-label",
        `Your ${r.kind === "help" ? "help request" : "hazard report"}: ${r.category ?? "Report"}, ${r.label}`,
      );
    });
  }, [reports, selectedId, mapRef]);

  useEffect(() => {
    const markers = markersRef.current;
    return () => {
      markers.forEach((marker) => marker.remove());
      markers.clear();
    };
  }, []);

  return null;
}
