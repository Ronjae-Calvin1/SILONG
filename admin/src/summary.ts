import { createContext, useContext } from "react";
import type { Summary } from "./api/types";

// The badge counts (GET /api/admin/summary), polled once for the whole console by SummaryProvider.
export interface SummaryValue {
  summary: Summary | null;
  refreshSummary: () => void; // ask again now, for example right after an action
}

export const SummaryContext = createContext<SummaryValue>({ summary: null, refreshSummary: () => undefined });

export function useSummary(): SummaryValue {
  return useContext(SummaryContext);
}
