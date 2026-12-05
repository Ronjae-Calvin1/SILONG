import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Facility, PlaceAdmin, Removal } from "../api/types";
import { useSummary } from "../summary";
import type { MapPoint } from "./PlaceMap";

// The handoff gives no interval for the Places lists; 60 s while the screen is open (plus after every action).
const PLACES_REFRESH_MS = 60_000;

export interface PlaceLists {
  pending: PlaceAdmin[]; // GET /api/admin/places: waiting for approval, longest waiting first
  rejected: PlaceAdmin[]; // GET /api/admin/places?status=rejected, newest first
  onMap: Facility[]; // GET /api/facilities (public): every approved place, hospitals and clinics too
  removed: Removal[]; // GET /api/evacuation-centers/removed
}

// Reads the four lists together, so the reviewer can compare a pending place with the one it may duplicate.
export function usePlaces() {
  const [lists, setLists] = useState<PlaceLists | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reload, setReload] = useState(0);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null); // when the lists last came in
  const [refreshing, setRefreshing] = useState(false); // the Refresh button was pressed and the answer is not back yet
  const { refreshSummary } = useSummary();

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const run = async () => {
      try {
        const [pending, rejected, onMap, removed] = await Promise.all([
          api.getAdminPlaces("pending"),
          api.getAdminPlaces("rejected"),
          api.getFacilities(),
          api.getRemoved(),
        ]);
        if (cancelled) return;
        setLists({ pending, rejected, onMap, removed });
        setError(null);
        setCheckedAt(new Date());
        setRefreshing(false);
      } catch (e) {
        if (cancelled) return;
        const err = e instanceof ApiError ? e : new ApiError(0, "Can't connect. Check your connection and try again.");
        setError(err); // the last lists stay on screen
        setRefreshing(false);
        if (err.status === 401 || err.status === 403) return; // the console is replaced by "You were signed out"
      }
      timer = window.setTimeout(run, PLACES_REFRESH_MS);
    };
    run();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [reload]);

  // After an action (or the Refresh button): read the lists and the badge counts again.
  const refresh = useCallback(() => {
    setRefreshing(true);
    setReload((n) => n + 1);
    refreshSummary();
  }, [refreshSummary]);

  return { lists, error, refresh, checkedAt, refreshing };
}

// Where the possible duplicate is, so the reviewer can see the other place. There is no "compare" endpoint:
// an approved one is in GET /api/facilities, a pending one in the same pending list, a removed one in the removed list.
export function duplicateOther(p: PlaceAdmin, lists: PlaceLists): { point: MapPoint | null; facility: Facility | null; pending: PlaceAdmin | null } {
  const d = p.possible_duplicate;
  if (!d) return { point: null, facility: null, pending: null };
  const facility = lists.onMap.find((f) => f.id === d.id) ?? null;
  const pending = lists.pending.find((x) => x.id === d.id) ?? null;
  const where = facility ?? pending;
  return {
    point: where ? { latitude: where.latitude, longitude: where.longitude, label: d.name, other: true } : null,
    facility,
    pending,
  };
}
