import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type maplibregl from "maplibre-gl";
import { api } from "../api/client";
import type { NearbyHazard } from "../types";

const REFRESH_MS = 20_000;

export type Point = { lat: number; lng: number };

export type NearbyState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; hazards: NearbyHazard[] };

export function useNearbyHazards(mapRef: RefObject<maplibregl.Map | null>, mapReady: boolean, userPos: Point | null) {
  const [state, setState] = useState<NearbyState>({ kind: "loading" });
  const [origin, setOrigin] = useState<Point | null>(null);
  const [retry, setRetry] = useState(0);
  // The position is read when the list is asked for, so a moving blue dot does not ask the server again.
  const userPosRef = useRef(userPos);
  useEffect(() => {
    userPosRef.current = userPos;
  });
  const hasPos = userPos !== null;

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    let stillHere = true;

    function ask() {
      if (!map) return;
      // The server needs no position now. `origin` is only used to show a distance on the hazard card.
      const middle = map.getCenter();
      const at = userPosRef.current ?? { lat: middle.lat, lng: middle.lng };
      api
        .getVerifiedHazards()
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

    ask();
    const timer = window.setInterval(ask, REFRESH_MS);
    return () => {
      stillHere = false;
      window.clearInterval(timer);
    };
  }, [mapRef, mapReady, hasPos, retry]);

  const tryAgain = useCallback(() => {
    setState({ kind: "loading" });
    setRetry((n) => n + 1);
  }, []);

  return { state, origin, tryAgain };
}
