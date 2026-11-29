// Data and helpers for the Emergency Hotlines panel.
// Emergency numbers come from the server (an Admin enters them). Hospital and clinic numbers
// are read from the facilities the map already loads. Nothing is typed here except 911.

import type { EmergencyCategory, EmergencyNumber, Facility, FacilityType } from "../types";
import { TYPE_LABEL, phoneLinks } from "./statusInfo";

export type HotlineCategory = "all" | "medical" | "accident" | "flood" | "violence" | "missing";

export const CATEGORIES: { id: HotlineCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "medical", label: "Medical" },
  { id: "accident", label: "Accident" },
  { id: "flood", label: "Flood" },
  { id: "violence", label: "Violence" },
  { id: "missing", label: "Missing person" },
];

// A number shown at the top of the panel, whatever chip is selected.
export interface GeneralHotline {
  key: string;
  number: string;
  name: string;
  description: string | null;
}

// Used while the server's list is loading, or when it can't be reached:
// 911 must ALWAYS be reachable, even with no connection to our server.
export const FALLBACK_HOTLINES: GeneralHotline[] = [
  { key: "fallback-911", number: "911", name: "National Emergency", description: null },
];

// The server says "missing_person"; the chip in this panel is called "missing".
const CHIP_FOR_CATEGORY: Record<EmergencyCategory, HotlineCategory> = {
  medical: "medical",
  accident: "accident",
  flood: "flood",
  violence: "violence",
  missing_person: "missing",
};

// General numbers (no category, like 911) go at the top of the panel.
export function buildGeneralHotlines(numbers: EmergencyNumber[]): GeneralHotline[] {
  return numbers
    .filter((n) => n.category === null)
    .map((n) => ({ key: `number-${n.id}`, number: n.number, name: n.name, description: n.description }));
}

// Numbers for one kind of emergency become cards under the chips (same look as hospital cards).
export function buildCategoryHotlines(numbers: EmergencyNumber[]): LocalHotline[] {
  const list: LocalHotline[] = [];
  numbers.forEach((n) => {
    if (n.category === null) return; // general numbers are shown at the top instead
    const phones = phoneLinks(n.number);
    if (phones.length === 0) return;
    const chip = CHIP_FOR_CATEGORY[n.category];
    list.push({
      id: `number-${n.id}`,
      name: n.name,
      description: n.description ?? "",
      tag: CATEGORIES.find((c) => c.id === chip)?.label ?? "",
      categories: [chip],
      phones,
    });
  });
  return list;
}

// Which emergency categories each facility type can answer.
// Only the sure match is listed. Add more lines here only when you are sure.
const CATEGORIES_BY_TYPE: Partial<Record<FacilityType, HotlineCategory[]>> = {
  hospital: ["medical"],
  clinic: ["medical"],
};

export interface LocalHotline {
  id: string;
  name: string;
  description: string;
  tag: string; // small label on the card, e.g. "Medical"
  categories: HotlineCategory[];
  phones: { text: string; href: string }[];
}

// Turns the loaded facilities into hotline cards. A facility with no usable
// phone number (missing or "N/A") is left out, so we never show a dead Call button.
export function buildLocalHotlines(facilities: Facility[]): LocalHotline[] {
  const list: LocalHotline[] = [];
  facilities.forEach((f) => {
    const categories = CATEGORIES_BY_TYPE[f.type];
    const phones = phoneLinks(f.contact);
    if (!categories || phones.length === 0) return;
    list.push({
      id: `facility-${f.id}`,
      name: f.name,
      description: f.address ? `${TYPE_LABEL[f.type]} · ${f.address}` : TYPE_LABEL[f.type],
      tag: CATEGORIES.find((c) => c.id === categories[0])?.label ?? "",
      categories,
      phones,
    });
  });
  return list;
}