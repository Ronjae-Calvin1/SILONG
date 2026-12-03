// Shapes of the admin answers the console uses (see docs/API.md).

export interface AdminUser {
  id: number;
  name: string;
  role: string; // always "admin": never branch on it, never show it
  idle_timeout_minutes: number;
}

// One row of GET /api/admin/users. `role` is always "admin" and is not shown.
export type AccountStatus = "active" | "locked_by_admin" | "locked_for_wrong_tries";
export interface Account {
  id: number;
  name: string;
  status: AccountStatus;
  locked_until: string | null;
  created_at: string;
  created_by: string | null;
  last_sign_in_at: string | null;
  message: string | null;
}

// GET /api/admin/blocked-phones: never a phone ID or hash.
export interface BlockedPhone {
  id: number;
  blocked_at: string;
  false_reports: number;
  expires_at: string | null;
}

export interface AuditEntry {
  id: number;
  created_at: string;
  actor_id: number | null;
  actor_name: string;
  actor_role: string | null;
  action: string;
  target: string | null;
  detail: unknown;
}

export interface ActivityItem {
  id: number;
  created_at: string;
  action: string;
  target: string | null;
  detail: unknown;
}

export interface MyActivity {
  server_time: string;
  handled_today: number;
  today_starts_at: string;
  items: ActivityItem[];
}

export interface SignInAnswer {
  token: string;
  token_type: string;
  user: AdminUser;
}

export type ReportKind = "help" | "hazard";
export type ReportStatus = "new" | "being_handled" | "resolved" | "false" | "cancelled";
export type HazardState = "pending" | "unconfirmed" | "verified";

export interface AdminReport {
  id: number;
  kind: ReportKind;
  status: ReportStatus;
  is_new_help: boolean;
  category: string | null;
  categories: string[];
  people: number | null;
  can_move: "yes" | "no" | "unsure" | null;
  latitude: number;
  longitude: number;
  contacts: string[];
  notes: string[];
  created_at: string;
  updated_at: string;
  taken_by: string | null;
  is_mine: boolean;
  distance_m: number | null;
  closed_by: string | null;
  resolution_note: string | null;
  false_reason: string | null;
  verified: boolean;
  verified_by: string | null;
  hazard_state: HazardState | null;
  phones: number;
  report_count: number;
  gone_reports: number; // phones that said "It is gone" (hazards only; never a phone id)
  may_be_gone: boolean; // gone_reports reached the server limit: ask an Admin to look again
}

export interface ReportsAnswer {
  server_time: string;
  refresh_seconds: number;
  new_help_count: number;
  has_new_help: boolean;
  latest_report_id: number | null;
  since: string | null;
  items: AdminReport[];
}

export interface Summary {
  new_reports: number;
  being_handled: number;
  mine: number;
  pending_places: number;
  removed_centers: number;
  server_time: string;
}

export interface ContactSettings {
  control_room_number: string | null;
  support_email: string | null;
  support_number: string | null;
}

export interface Advisory {
  id: number; title: string; details: string; summary: string; organization: string; source_url: string;
  is_official: boolean; pinned: boolean; published_at: string; updated_at: string | null;
}
export interface AdvisorySource { id: number; name: string }
export type EmergencyCategory = "medical" | "accident" | "flood" | "violence" | "missing_person";
export interface EmergencyNumber { id: number; number: string; name: string; description: string | null; position: number; category: EmergencyCategory | null }

// Only what the Live map needs from GET /api/facilities.
export interface Place {
  id: number;
  name: string;
  type: string;
  latitude: number;
  longitude: number;
  address?: string | null; // shown when a facility pin is clicked
}

// ---- Places screen (handoff 2.3) ----

export type FacilityType = "evacuation_center" | "hospital" | "clinic";

// The latest status of a place on the map (StatusOut).
export interface FacilityStatus {
  id: number;
  status: string; // evacuation center: open, almost_full, full, closed; hospital or clinic: open, busy, full, closed
  people_inside: number | null;
  max_capacity: number | null;
  resources: string[];
  note: string | null;
  updated_at: string;
  is_outdated: boolean;
  source: "user" | "official";
  source_label: string;
  message?: string | null;
}

// A place on the map, as GET /api/facilities returns it (FacilityOut).
export interface Facility extends Place {
  type: FacilityType;
  key: string | null;
  address: string | null;
  contact: string | null;
  notes: string | null;
  source: string; // "osm" | "manual" | "user" (added through the app)
  center_type: string | null;
  approval_status: string;
  status: FacilityStatus | null;
  people_inside: number | null;
  max_capacity: number | null;
  spaces_left: number | null;
  percent_full: number | null;
  is_outdated: boolean | null;
}

// The existing center an added place looks like (same name within 30 m).
export interface Duplicate {
  id: number;
  key: string;
  name: string;
  distance_m: number;
  approval_status: string; // "approved" | "pending"
  removed: boolean;
}

// An added place as an Admin sees it (GET /api/admin/places, and the answer of approve, reject and edit).
export interface PlaceAdmin {
  id: number;
  key: string;
  name: string;
  center_type: string; // "permanent" | "temporary"
  barangay: string | null;
  address: string | null;
  contact: string | null;
  max_capacity: number;
  latitude: number;
  longitude: number;
  note: string | null;
  approval_status: string; // "pending" | "rejected" | "approved"
  submitted_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  reject_reason: string | null;
  possible_duplicate: Duplicate | null;
  is_removed: boolean;
  message: string | null;
}

// Only the fields to change. An empty text clears it (not the name).
export interface PlaceEdit {
  name?: string;
  address?: string;
  barangay?: string;
  contact?: string;
  note?: string;
}

// A removed evacuation center (GET /api/evacuation-centers/removed, and the answer of remove).
export interface Removal {
  id: number;
  key: string;
  name: string;
  removed_at: string;
  removed_by: string | null;
  delete_after: string | null;
  days_left: number | null;
  message: string | null;
}

// One row of GET /api/admin/facilities/{id}/status-history, newest first.
export interface StatusHistoryRow {
  id: number;
  kind: string; // "report" | "override" | "capacity"
  status: string;
  people_inside: number | null;
  max_capacity: number | null;
  resources: string[];
  note: string | null;
  updated_at: string;
  source: string;
  source_label: string;
  changed_by: string | null;
}

export interface StatusOverride {
  status: string;
  people_inside?: number;
  max_capacity?: number;
  resources?: string[];
  note?: string;
  reason?: string;
}

export interface ReportQuery {
  status?: "new" | "handling" | "resolved";
  kind?: "help" | "hazard"; // only help requests, or only hazards
  mine?: boolean;
  since?: string;
  latitude?: number;
  longitude?: number;
}
