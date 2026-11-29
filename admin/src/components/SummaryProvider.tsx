import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "../api/client";
import type { Summary } from "../api/types";
import { SummaryContext } from "../summary";

// Same rhythm as the report list (refresh_seconds is 10).
const SUMMARY_MS = 10_000;

// Polls the badge counts for every screen (Live map, Places, ...), not only the Live map.
// It lives inside the signed-in console, so signing out (or "You were signed out") unmounts it and the polling stops.
export default function SummaryProvider({ children }: { children: ReactNode }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const run = async () => {
      try {
        const answer = await api.getSummary();
        if (cancelled) return;
        setSummary(answer);
      } catch (e) {
        // 401 or 403: the whole console is replaced by "You were signed out", so stop here.
        if (cancelled || (e instanceof ApiError && (e.status === 401 || e.status === 403))) return;
        // Anything else (no connection): keep the last numbers and try again at the next tick.
      }
      timer = window.setTimeout(run, SUMMARY_MS);
    };
    run();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [reload]);

  const refreshSummary = useCallback(() => setReload((n) => n + 1), []);
  const value = useMemo(() => ({ summary, refreshSummary }), [summary, refreshSummary]);
  return <SummaryContext.Provider value={value}>{children}</SummaryContext.Provider>;
}
