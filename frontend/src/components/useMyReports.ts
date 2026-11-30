import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { MyReportItem } from "../types";

const REFRESH_MS = 60_000;

// This phone's reports that are still open (New or Being handled). Resolved ones leave the map.
// A failed call keeps the list we already have.
export function useMyOpenReports() {
  const [reports, setReports] = useState<MyReportItem[]>([]);

  const refresh = useCallback(() => {
    api
      .getMyReports()
      .then((list) => setReports(list.filter((r) => r.status !== "resolved")))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    const id = window.setInterval(refresh, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [refresh]);

  return { reports, refresh };
}
