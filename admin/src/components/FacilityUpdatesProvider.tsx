import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "../api/client";
import type { Facility } from "../api/types";
import { FacilityUpdatesContext } from "../facilityUpdates";

// Same rhythm as the Facilities lists (usePlaces.ts).
const FACILITIES_MS = 60_000;
// facility id -> id of the latest status this browser has seen. Kept per browser, like the read reports.
const SEEN_KEY = "silong-admin:seen-facility-status";

type Seen = Record<number, number>;

function readSeen(): Seen | null {
  try {
    const stored = window.localStorage.getItem(SEEN_KEY);
    return stored ? (JSON.parse(stored) as Seen) : null; // null = this browser has never opened the console
  } catch {
    return null;
  }
}

// Polls the facilities on the map for every screen, so the Facilities tab can show "N new" anywhere.
// A status is new when its id differs from the one seen last. The first time, everything on the map counts as seen,
// so the Admin does not start with a dot on every facility.
export default function FacilityUpdatesProvider({ children }: { children: ReactNode }) {
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [seen, setSeen] = useState<Seen | null>(readSeen);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const run = async () => {
      try {
        const list = await api.getFacilities();
        if (cancelled) return;
        setFacilities(list);
        setSeen((prev) => {
          if (prev) return prev;
          const first: Seen = {};
          for (const f of list) if (f.status) first[f.id] = f.status.id;
          return first;
        });
      } catch (e) {
        if (cancelled || (e instanceof ApiError && (e.status === 401 || e.status === 403))) return;
      }
      timer = window.setTimeout(run, FACILITIES_MS);
    };
    run();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [reload]);

  useEffect(() => {
    if (!seen) return;
    try {
      window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
    } catch {
      // Storage full or blocked: the dots simply come back after a reload.
    }
  }, [seen]);

  const isNew = useCallback((f: Facility) => Boolean(f.status && seen && seen[f.id] !== f.status.id), [seen]);
  const markSeen = useCallback((f: Facility) => {
    const statusId = f.status?.id;
    if (statusId === undefined) return;
    setSeen((prev) => (prev && prev[f.id] === statusId ? prev : { ...(prev ?? {}), [f.id]: statusId }));
  }, []);
  const refreshUpdates = useCallback(() => setReload((n) => n + 1), []);
  const newCount = useMemo(() => facilities.filter(isNew).length, [facilities, isNew]);

  const value = useMemo(() => ({ newCount, isNew, markSeen, refreshUpdates }), [newCount, isNew, markSeen, refreshUpdates]);
  return <FacilityUpdatesContext.Provider value={value}>{children}</FacilityUpdatesContext.Provider>;
}
