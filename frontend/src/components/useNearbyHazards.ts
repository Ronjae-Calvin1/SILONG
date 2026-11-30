import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type maplibregl from "maplibre-gl";
import { api } from "../api/client";
import type { NearbyHazard } from "../types";
import { distanceKm } from "./geo";

// Ask again every minute (the facility pins refresh at the same pace).
const REFRESH_MS = 60_000;
// When location is off we ask around the middle of the map, and only again once it moved this far.
const MOVE_MIN_KM = 0.3;

export type Point = { lat: number; lng: number };

export type NearbyState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; hazards: NearbyHazard[] };

// Verified hazards within 1 km of the person (or of the middle of the map when location is off).
// `origin` is the point the last answer was for.
export function useNearbyHazards(mapRef: RefObject<maplibregl.Map | null>, mapReady: boolean, userPos: Point | null) {
  const [state, setState] = useState<NearbyState>({ kind: "loading" });
  const [origin, setOrigin] = useState<Point | null>(null);
  const lastAskedRef = useRef<Point | null>(null);
  const [retry, setRetry] = useState(0);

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
          if (!stillHere) return;
          // Only hazards an Admin has checked are shown to the public.
          setState({ kind: "ready", hazards: list.filter((h) => h.status === "verified") });
          setOrigin(at);
        })
        .catch(() => {
          // Keep what is already on the map; show the error only if there is nothing yet.
          if (stillHere) setState((s) => (s.kind === "ready" ? s : { kind: "error" }));
        });
    }

    function onMoveEnd() {
      if (!userPos) ask(false);
    }

    ask(true);
    map.on("moveend", onMoveEnd);
    const timer = window.setInterval(() => ask(true), REFRESH_MS);
    return () => {
      stillHere = false;
      map.off("moveend", onMoveEnd);
      window.clearInterval(timer);
    };
  }, [mapRef, mapReady, userPos, retry]);

  const tryAgain = useCallback(() => {
    setState({ kind: "loading" });
    setRetry((n) => n + 1);
  }, []);

  return { state, origin, tryAgain };
}
