import { api } from "../api/client";
import type { MyReportItem } from "../types";

// The same reference the admin console shows, for example SIL-0008.
export const reportRef = (id: number) => `SIL-${String(id).padStart(4, "0")}`;

// The person's own activity (there are no accounts):
// - reports: the server keeps them; we ask GET /api/reports/mine with this phone's ID.
// - suggested places: this phone remembers which ones it added (their ids, in localStorage),
//   and the server says whether each one is waiting for approval or on the map.

const PLACES_KEY = "silong:my-places"; // written when an evacuation center is added here

export interface MyPlace {
  id: number;
  name: string;
  kind: string;
  savedAt: string; // ISO time
}

function readList(key: string): unknown[] {
  try {
    const raw = localStorage.getItem(key);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// Newest first.
export function loadMyPlaces(): MyPlace[] {
  return readList(PLACES_KEY)
    .filter(
      (x): x is MyPlace =>
        !!x && typeof (x as MyPlace).id === "number" && typeof (x as MyPlace).name === "string",
    )
    .reverse();
}

export function rememberMyPlace(place: MyPlace): void {
  try {
    const list = readList(PLACES_KEY).filter((x) => (x as MyPlace).id !== place.id);
    list.push(place);
    localStorage.setItem(PLACES_KEY, JSON.stringify(list));
  } catch {
  }
}

export type MyReportsState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; reports: MyReportItem[] };

export async function fetchMyReports(): Promise<MyReportsState> {
  try {
    const reports = await api.getMyReports();
    return { kind: "ready", reports };
  } catch {
    return { kind: "error", message: "Could not load your reports. Check your connection and try again." };
  }
}

export type PlaceStatus = "pending" | "approved" | "gone";

export interface MyPlaceWithStatus extends MyPlace {
  status: PlaceStatus;
}

export type MyPlacesState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; places: MyPlaceWithStatus[] };

export async function fetchMyPlaces(): Promise<MyPlacesState> {
  const saved = loadMyPlaces();
  if (saved.length === 0) return { kind: "ready", places: [] }; // nothing to ask about

  try {
    const facilities = await api.getFacilities();
    const places = saved.map((place) => {
      const found = facilities.find((f) => f.id === place.id);
      let status: PlaceStatus;
      if (!found) status = "gone";
      else if (found.approval_status === "pending") status = "pending";
      else status = "approved";
      return { ...place, status };
    });
    return { kind: "ready", places };
  } catch {
    return { kind: "error", message: "Could not load your places. Check your connection and try again." };
  }
}