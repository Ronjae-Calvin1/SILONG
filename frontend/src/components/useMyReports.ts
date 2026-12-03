import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import type { MyReportItem } from "../types";

const REFRESH_MS = 60_000;

export const RESOLVED_PIN_MINUTES = 1;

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
        (r) =>
          r.status !== "cancelled" &&
          (r.status !== "resolved" || tick - new Date(r.updated_at).getTime() < RESOLVED_PIN_MINUTES * 60_000),
      ),
    [all, tick],
  );

  return { reports, refresh };
}