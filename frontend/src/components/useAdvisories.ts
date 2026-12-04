import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import { idToString, parseApiTime } from "../api/convert";
import type { Advisory } from "../types";
import type { WarningItem } from "./WarningsTab";
import type { UpdateItem } from "./UpdatesTab";

// Same three situations as the weather. "checkedAt" is when we got the list (the Warnings tab shows it).
export type AdvisoriesState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; advisories: Advisory[]; checkedAt: Date };

// Advisories change rarely (an Admin types them in), so every 5 minutes is enough.
const REFRESH_EVERY_MS = 5 * 60 * 1000;

async function fetchAdvisories(): Promise<AdvisoriesState> {
  try {
    const advisories = await api.getAdvisories();
    return { kind: "ready", advisories, checkedAt: new Date() };
  } catch (err) {
    const message = err instanceof ApiError ? err.detail : "Could not load advisories. Please try again.";
    return { kind: "error", message };
  }
}

// One list from the server feeds both tabs (AlertsSheet splits it by `kind`):
// - Warnings = posts an Admin added as warnings, from official sources only (PAGASA, NDRRMC, CDRRMO, ...)
// - Updates  = posts an Admin added as updates: local news and social media posts, any source
export function useAdvisories() {
  const [advisories, setAdvisories] = useState<AdvisoriesState>({ kind: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  useEffect(() => {
    let stillHere = true;
    function load() {
      fetchAdvisories().then((result) => {
        if (stillHere) setAdvisories(result);
      });
    }
    load();
    const timer = window.setInterval(load, REFRESH_EVERY_MS);
    return () => {
      stillHere = false;
      window.clearInterval(timer);
    };
  }, []);

  // The "Try again" buttons in both tabs.
  function retryAdvisories() {
    setRefreshError(null);
    setAdvisories({ kind: "loading" });
    fetchAdvisories().then(setAdvisories);
  }

  // The "Refresh" buttons in both tabs: the list stays on screen while it loads, and stays after a failed call.
  function refreshAdvisories() {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshError(null);
    fetchAdvisories().then((result) => {
      if (result.kind === "error") {
        setAdvisories((prev) => (prev.kind === "ready" ? prev : result));
        setRefreshError(result.message);
      } else {
        setAdvisories(result);
      }
      setRefreshing(false);
    });
  }

  return { advisories, retryAdvisories, refreshAdvisories, refreshing, refreshError };
}

// ---------- Turning a server advisory into what each tab shows ----------
// The tabs were built before the server, so they use their own names for the same things.

export function toWarningItem(a: Advisory): WarningItem {
  return {
    id: idToString(a.id),
    title: a.title,
    details: a.details,
    organization: a.organization,
    issuedAt: parseApiTime(a.published_at),
    bulletinUrl: a.source_url,
  };
}

export function toUpdateItem(a: Advisory): UpdateItem {
  return {
    id: idToString(a.id),
    organization: a.organization,
    publishedAt: parseApiTime(a.published_at),
    summary: a.summary,
    sourceUrl: a.source_url,
    isOfficial: a.is_official,
  };
}