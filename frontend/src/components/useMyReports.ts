import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import type { MyReportItem } from "../types";

const REFRESH_MS = 60_000;
// A Resolved report stays on this phone's map this long (counted from its last change), so the sender sees "Resolved".
// After that it is only in My Reports.
export const RESOLVED_PIN_MINUTES = 60;

// This phone's reports that belong on its map: open ones, and Resolved ones for a short time.
// A failed call keeps the list we already have. The age is checked again every minute.
export function useMyMapReports() {
  const [all, setAll] = useState<MyReportItem[]>([]);
  const [tick, setTick] = useState(() => Date.now());

  const refresh = useCallback(() => {
    api
      .getMyReports()
      .then(setAll)
      .catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    const id = window.setInterval(() => {
      setTick(Date.now());
      refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [refresh]);

  const reports = useMemo(
    () =>
      all.filter(
        (r) => r.status !== "resolved" || tick - new Date(r.updated_at).getTime() < RESOLVED_PIN_MINUTES * 60_000,
      ),
    [all, tick],
  );

  return { reports, refresh };
}
