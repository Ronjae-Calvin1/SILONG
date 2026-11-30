import { useEffect, type RefObject } from "react";
import type maplibregl from "maplibre-gl";
import type { GeoJSONSource } from "maplibre-gl";

type Props = {
  mapRef: RefObject<maplibregl.Map | null>;
  mapReady: boolean;
  center: { lat: number; lng: number } | null; // null = no circle
  km: number;
};

const SOURCE = "near-me-circle";

type CircleData = Parameters<GeoJSONSource["setData"]>[0];

// A ring of points `km` around the center, as a GeoJSON line.
function ring(lat: number, lng: number, km: number): CircleData {
  const coords: [number, number][] = [];
  const dLat = km / 111.32;
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    coords.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } };
}

const EMPTY: CircleData = { type: "FeatureCollection", features: [] };

// The dashed "1 km around you" circle of Hazards near me.
export function NearMeCircle({ mapRef, mapReady, center, km }: Props) {
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (!map.getSource(SOURCE)) {
      map.addSource(SOURCE, { type: "geojson", data: EMPTY });
      map.addLayer({
        id: SOURCE,
        type: "line",
        source: SOURCE,
        paint: { "line-color": "#b7791f", "line-width": 2.5, "line-dasharray": [2, 2] },
      });
    }
    const source = map.getSource(SOURCE) as GeoJSONSource | undefined;
    source?.setData(center ? ring(center.lat, center.lng, km) : EMPTY);
  }, [mapRef, mapReady, center, km]);

  return null;
}
