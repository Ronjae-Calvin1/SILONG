import { useEffect, useRef, type RefObject } from "react";
import maplibregl from "maplibre-gl";
import type { MyReportItem } from "../types";
import type { Point } from "./useNearbyHazards";

type Props = {
  mapRef: RefObject<maplibregl.Map | null>;
  reports: MyReportItem[]; // this phone's open reports, and Resolved ones for a short time
  // The approximate spot of the public hazard this report belongs to, or null when it is not known.
  approxSpot: (report: MyReportItem) => Point | null;
  selectedId: number | null;
  onSelect: (id: number) => void;
};

// This phone's own reports. A help request and a hazard that is not verified yet are drawn at the spot that was sent.
// A verified hazard is drawn at the approximate spot (the same spot everyone sees), and this is the only pin for it.
// Own pins never pulse. Only this phone sees them.
export function MyReportPins({ mapRef, reports, approxSpot, selectedId, onSelect }: Props) {
  const markersRef = useRef<Map<number, maplibregl.Marker>>(new Map());
  // The approximate spot is remembered, so a hazard that is Resolved does not jump back to the exact spot.
  const approxRef = useRef<Map<number, Point>>(new Map());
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
      const approx = r.kind === "hazard" && r.verified ? approxSpot(r) : null;
      if (approx) approxRef.current.set(r.id, approx);
      const spot =
        r.kind === "hazard" && r.verified
          ? (approx ?? approxRef.current.get(r.id) ?? { lat: r.latitude, lng: r.longitude })
          : { lat: r.latitude, lng: r.longitude };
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
        tag.textContent = "Your report";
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
          .setLngLat([spot.lng, spot.lat])
          .addTo(map);
        markers.set(r.id, marker);
      }
      marker.setLngLat([spot.lng, spot.lat]);
      const el = marker.getElement();
      el.dataset.kind = r.kind;
      el.dataset.resolved = String(r.status === "resolved");
      el.dataset.selected = String(r.id === selectedId);
      const dot = el.querySelector(".my-report-dot");
      if (dot) dot.textContent = r.kind === "help" ? "!" : "";
      el.setAttribute(
        "aria-label",
        `Your ${r.kind === "help" ? "help request" : "hazard report"}: ${r.category ?? "Report"}, ${r.label}`,
      );
    });
  }, [reports, approxSpot, selectedId, mapRef]);

  useEffect(() => {
    const markers = markersRef.current;
    return () => {
      markers.forEach((marker) => marker.remove());
      markers.clear();
    };
  }, []);

  return null;
}
