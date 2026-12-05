import { useEffect, useRef } from "react";
import { distanceKm } from "./geo";

export type LivePoint = { lat: number; lng: number };
// Where the phone is heading, 0 = north, 90 = east. null = not known yet (standing still since the start).
export type LiveMove = LivePoint & { heading: number | null };

// A new position counts only after the phone moved this far, so GPS jitter does not shake the dot.
const MOVE_M = 25;
// Readings less exact than this (often indoors) are skipped.
const WORST_ACCURACY_M = 100;

// Compass direction (0 = north, 90 = east) from one point to the next, for the arrow when the phone gives none.
function bearingDeg(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(rad(bLng - aLng)) * Math.cos(rad(bLat));
  const x = Math.cos(rad(aLat)) * Math.sin(rad(bLat)) - Math.sin(rad(aLat)) * Math.cos(rad(bLat)) * Math.cos(rad(bLng - aLng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// Keeps the location arrow following the phone, with no button press, and turned the way it is going.
// - Runs only when `active` (the user already shared their location once), so it never opens a permission pop-up.
// - Runs only while the page is on screen: it stops when the tab is hidden or the phone is locked (battery),
//   and starts again when the page is back.
// - It never moves the map. It sends nothing to the server.
export function useLiveLocation(active: boolean, last: LivePoint | null, onMove: (p: LiveMove) => void) {
  const lastRef = useRef(last);
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    lastRef.current = last;
    onMoveRef.current = onMove;
  });

  useEffect(() => {
    if (!active || !("geolocation" in navigator)) return;
    let watchId: number | null = null;
    const start = () => {
      if (watchId !== null || document.hidden) return;
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (pos.coords.accuracy > WORST_ACCURACY_M) return;
          const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          const prev = lastRef.current;
          if (prev && distanceKm(prev.lat, prev.lng, p.lat, p.lng) * 1000 < MOVE_M) return;
          // The phone's own heading when it gives one (moving), else the direction from the last point.
          const fromPhone = pos.coords.heading;
          const heading =
            fromPhone !== null && Number.isFinite(fromPhone) ? fromPhone : prev ? bearingDeg(prev.lat, prev.lng, p.lat, p.lng) : null;
          lastRef.current = p;
          onMoveRef.current({ ...p, heading });
        },
        () => undefined, // keep the last dot; the ◎ button still shows a message when it fails
        { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
      );
    };
    const stop = () => {
      if (watchId === null) return;
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [active]);
}
