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

// One list from the server feeds both tabs:
// - Warnings = only the advisories from official sources (PAGASA, NDRRMC, CDRRMO, ...)
// - Updates  = every advisory, official or not
export function useAdvisories() {
  const [advisories, setAdvisories] = useState<AdvisoriesState>({ kind: "loading" });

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
    setAdvisories({ kind: "loading" });
    fetchAdvisories().then(setAdvisories);
  }

  return { advisories, retryAdvisories };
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