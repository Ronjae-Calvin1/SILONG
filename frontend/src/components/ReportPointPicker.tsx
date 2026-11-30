import { useEffect, useRef, useState, type RefObject } from "react";
import maplibregl from "maplibre-gl";
import { Icon } from "./icons";
import type { Point } from "./useNearbyHazards";

type Props = {
  mapRef: RefObject<maplibregl.Map | null>;
  showPin: boolean; // the report form is open or the person is picking
  picking: boolean; // "Pick on map": the form steps aside and a tap on the main map sets the spot
  kind: "help" | "hazard";
  point: Point | null;
  placeLine: string | null; // "Near <facility> · coordinates"
  onPoint: (p: Point | null) => void;
  onDone: () => void;
};

// The report's spot on the main map: a draggable pin, and the "Pick on map" bar.
export function ReportPointPicker({ mapRef, showPin, picking, kind, point, placeLine, onPoint, onDone }: Props) {
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const onPointRef = useRef(onPoint);
  useEffect(() => {
    onPointRef.current = onPoint;
  }, [onPoint]);
  // The spot from before "Pick on map", so Cancel can put it back.
  const [before, setBefore] = useState<Point | null>(null);
  const [wasPicking, setWasPicking] = useState(false);
  if (picking !== wasPicking) {
    setWasPicking(picking);
    if (picking) setBefore(point);
  }

  // The pin: shown while the form is open and there is a spot. Its colour follows the report type.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!showPin || !point) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const color = kind === "help" ? "#c62222" : "#c8962b";
    const old = markerRef.current;
    if (old && old.getElement().dataset.color !== color) {
      old.remove();
      markerRef.current = null;
    }
    if (!markerRef.current) {
      const created = new maplibregl.Marker({ color, draggable: true }).setLngLat([point.lng, point.lat]).addTo(map);
      created.getElement().dataset.color = color;
      created.getElement().classList.add("report-spot-pin");
      created.on("dragend", () => {
        const at = created.getLngLat();
        onPointRef.current({ lat: at.lat, lng: at.lng });
      });
      markerRef.current = created;
    } else {
      markerRef.current.setLngLat([point.lng, point.lat]);
    }
  }, [mapRef, showPin, point, kind]);

  useEffect(
    () => () => {
      markerRef.current?.remove();
      markerRef.current = null;
    },
    [],
  );

  // While picking, a tap on the map moves the spot there.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !picking) return;
    const onClick = (e: maplibregl.MapMouseEvent) => {
      if (markerRef.current?.getElement().contains(e.originalEvent.target as Node)) return;
      onPointRef.current({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    };
    map.on("click", onClick);
    map.getCanvas().style.cursor = "crosshair";
    return () => {
      map.off("click", onClick);
      map.getCanvas().style.cursor = "";
    };
  }, [mapRef, picking]);

  useEffect(() => {
    if (!picking) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onPointRef.current(before);
      onDone();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picking, before, onDone]);

  if (!picking) return null;

  function cancel() {
    onPoint(before);
    onDone();
  }

  return (
    <div className="evac-pick-drawer">
      <button type="button" className="evac-pick-x" aria-label="Cancel picking the spot" onClick={cancel}>
        <Icon name="close" />
      </button>
      <div className="evac-pick-top" role="status" aria-live="polite">
        <p className="evac-pick-step">{kind === "help" ? "Help request" : "Hazard report"}</p>
        <h2 className="evac-pick-title">{point ? "Spot selected" : "Choose the spot"}</h2>
        <p className="evac-pick-hint">
          {point ? "Drag the pin, or tap the map, to move it." : "Tap the map where it is."}
        </p>
      </div>
      <div className="evac-pick-bar">
        <p className="evac-pick-location">
          <span className="evac-pick-location-label">Selected location</span>
          {point && placeLine ? (
            <strong className="evac-pick-location-value">{placeLine}</strong>
          ) : (
            <span className="evac-pick-location-empty">None yet</span>
          )}
        </p>
        <div className="evac-pick-actions">
          <button type="button" className="evac-pick-btn evac-pick-cancel" onClick={cancel}>
            Cancel
          </button>
          <button type="button" className="evac-pick-btn evac-pick-continue" disabled={!point} onClick={onDone}>
            Use this spot
          </button>
        </div>
      </div>
    </div>
  );
}
