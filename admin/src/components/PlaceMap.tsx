import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { DEFAULT_CENTER, MAP_STYLE } from "./mapStyle";

export interface MapPoint {
  latitude: number;
  longitude: number;
  label: string;
  other?: boolean; // the possible duplicate: drawn in another colour
}

// A small location preview for the Places screen. The size comes from the `.place-map` box in admin.css
// (an explicit height), and the map fills it with `.place-map > .map { position: absolute; inset: 0 }`.
// MapLibre's own CSS sets `position: relative` on the map element, so a bare `.map` rule would give it 0 px.
export default function PlaceMap({ points }: { points: MapPoint[] }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    if (!box.current) return;
    const map = new maplibregl.Map({
      container: box.current,
      style: MAP_STYLE,
      center: DEFAULT_CENTER,
      zoom: 16,
      attributionControl: { compact: true },
    });
    map.scrollZoom.disable(); // the page scrolls, not the map
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    const pins = markers.current;
    return () => {
      pins.forEach((m) => m.remove());
      pins.length = 0;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // `points` is a new array on every render, so the pins follow its text form instead.
  const pointsKey = JSON.stringify(points);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const pts = JSON.parse(pointsKey) as MapPoint[];
    markers.current.forEach((m) => m.remove());
    markers.current.length = 0;
    for (const p of pts) {
      const el = document.createElement("div");
      const dot = document.createElement("span");
      dot.className = p.other ? "pin pin-other" : "pin pin-new-place";
      dot.title = p.label;
      el.appendChild(dot);
      markers.current.push(new maplibregl.Marker({ element: el }).setLngLat([p.longitude, p.latitude]).addTo(map));
    }
    if (pts.length > 1) {
      const b = new maplibregl.LngLatBounds();
      pts.forEach((p) => b.extend([p.longitude, p.latitude]));
      map.fitBounds(b, { padding: 50, maxZoom: 17, duration: 0 });
    } else if (pts.length === 1) {
      map.jumpTo({ center: [pts[0].longitude, pts[0].latitude], zoom: 16 });
    }
  }, [pointsKey]);

  return (
    <div className="place-map">
      <div ref={box} className="map" />
    </div>
  );
}
