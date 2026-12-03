import type { AuditEntry } from "../api/types";
import { reference } from "./format";

type AuditSentence = (entry: AuditEntry) => string;
type AuditTagTone = "success" | "info" | "warning" | "danger" | "neutral";

export interface AuditTag {
  label: string;
  tone: AuditTagTone;
}

function actorName(entry: AuditEntry): string {
  const name = entry.actor_name.trim();
  if (!name || name === "(system)") return "The system";
  return name === "setup script" ? "The setup script" : name;
}

function detailObject(entry: AuditEntry): Record<string, unknown> {
  if (entry.detail && typeof entry.detail === "object" && !Array.isArray(entry.detail)) {
    return entry.detail as Record<string, unknown>;
  }
  return {};
}

function detailText(entry: AuditEntry, key: string): string | null {
  const value = detailObject(entry)[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function detailCount(entry: AuditEntry, key: string): number | null {
  const value = detailObject(entry)[key];
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function namedTarget(target: string | null, fallback: string): string {
  const match = target?.match(/^[^:]+:\d+\s+\((.*)\)$/);
  return match?.[1] || fallback;
}

function reportSubject(entry: AuditEntry, defaultKind?: string): string {
  const id = entry.target?.match(/^reports?:(\d+)/i)?.[1];
  const kind = detailText(entry, "kind") ?? defaultKind;
  const subject = kind === "help" ? "help request" : kind === "hazard" ? "hazard" : "report";
  return id ? `${subject} ${reference(Number(id))}` : subject;
}

function countPhrase(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

const SENTENCES: Record<string, AuditSentence> = {
  "advisory.create": (entry) => `${actorName(entry)} created advisory ${namedTarget(entry.target, "an advisory")}`,
  "advisory.delete": (entry) => `${actorName(entry)} deleted advisory ${namedTarget(entry.target, "an advisory")}`,
  "advisory.pin": (entry) => `${actorName(entry)} pinned advisory ${namedTarget(entry.target, "an advisory")}`,
  "advisory.unpin": (entry) => `${actorName(entry)} unpinned advisory ${namedTarget(entry.target, "an advisory")}`,
  "advisory.update": (entry) => `${actorName(entry)} updated advisory ${namedTarget(entry.target, "an advisory")}`,
  "advisory_source.add": (entry) => `${actorName(entry)} added advisory source ${namedTarget(entry.target, "a source")}`,
  "advisory_source.remove": (entry) => `${actorName(entry)} removed advisory source ${namedTarget(entry.target, "a source")}`,
  "advisory_source.update": (entry) => `${actorName(entry)} updated advisory source ${namedTarget(entry.target, "a source")}`,
  "auth.auto_lock": (entry) => `The system locked ${namedTarget(entry.target, "an Admin account")} after too many sign-in attempts`,
  "auth.change_password": (entry) => `${actorName(entry)} changed their password`,
  "auth.sign_in": (entry) => `${actorName(entry)} signed in`,
  "auth.sign_out": (entry) => `${actorName(entry)} signed out`,
  "capacity.correct": (entry) => `${actorName(entry)} corrected capacity for ${namedTarget(entry.target, "a facility")}`,
  "emergency_number.add": (entry) => `${actorName(entry)} added emergency contact ${namedTarget(entry.target, "a contact")}`,
  "emergency_number.remove": (entry) => `${actorName(entry)} removed emergency contact ${namedTarget(entry.target, "a contact")}`,
  "emergency_number.reorder": (entry) => `${actorName(entry)} changed the order of emergency contacts`,
  "emergency_number.update": (entry) => `${actorName(entry)} updated emergency contact ${namedTarget(entry.target, "a contact")}`,
  "place.approve": (entry) => `${actorName(entry)} approved facility ${namedTarget(entry.target, "a facility")}`,
  "place.delete": (entry) => `${actorName(entry)} permanently deleted facility ${namedTarget(entry.target, "a facility")}`,
  "place.edit": (entry) => `${actorName(entry)} edited facility ${namedTarget(entry.target, "a facility")}`,
  "place.purge": (entry) => {
    const deleted = detailCount(entry, "deleted");
    return deleted === null
      ? "The system removed old facilities that had passed their retention period"
      : `The system permanently deleted ${countPhrase(deleted, "facility", "facilities")} after the retention period`;
  },
  "place.reject": (entry) => `${actorName(entry)} rejected facility ${namedTarget(entry.target, "a facility")}`,
  "place.remove": (entry) => `${actorName(entry)} removed facility ${namedTarget(entry.target, "a facility")}`,
  "place.restore": (entry) => `${actorName(entry)} restored facility ${namedTarget(entry.target, "a facility")}`,
  "report.block_expired": (entry) => {
    const lifted = detailCount(entry, "lifted");
    return lifted === null
      ? "The system cleared expired phone blocks"
      : `The system cleared ${countPhrase(lifted, "expired phone block", "expired phone blocks")}`;
  },
  "report.mark_false": (entry) => `${actorName(entry)} marked ${reportSubject(entry)} as false`,
  "report.phone_blocked": (entry) => {
    const id = detailCount(entry, "after_report");
    return `${actorName(entry)} blocked a phone${id === null ? "" : ` after report ${reference(id)}`}`;
  },
  "report.phone_unblocked": (entry) => `${actorName(entry)} unblocked a phone`,
  "report.purge": (entry) => {
    const deleted = detailCount(entry, "deleted");
    return deleted === null
      ? "The system deleted old reports that had passed their retention period"
      : `The system permanently deleted ${countPhrase(deleted, "old report", "old reports")}`;
  },
  "report.release": (entry) => `${actorName(entry)} released ${reportSubject(entry)}`,
  "report.resolve": (entry) => `${actorName(entry)} resolved ${reportSubject(entry)}`,
  "report.take": (entry) => `${actorName(entry)} took ${reportSubject(entry)}`,
  "report.verify": (entry) => `${actorName(entry)} verified ${reportSubject(entry, "hazard")}`,
  "settings.contact_update": (entry) => `${actorName(entry)} updated control-room contact settings`,
  "status.override": (entry) => `${actorName(entry)} overrode the facility status for ${namedTarget(entry.target, "a facility")}`,
  "status.update": (entry) => `${actorName(entry)} updated the official status for ${namedTarget(entry.target, "a facility")}`,
  "user.create": (entry) => `${actorName(entry)} created Admin account ${namedTarget(entry.target, "an account")}`,
  "user.lock": (entry) => `${actorName(entry)} locked Admin account ${namedTarget(entry.target, "an account")}`,
  "user.remove": (entry) => `${actorName(entry)} removed Admin account ${namedTarget(entry.target, "an account")}`,
  "user.reset_password": (entry) => `${actorName(entry)} reset the password for Admin account ${namedTarget(entry.target, "an account")}`,
  "user.role_migrated": (entry) => `The system migrated ${namedTarget(entry.target, "an account")} to the Admin role`,
  "user.unlock": (entry) => `${actorName(entry)} unlocked Admin account ${namedTarget(entry.target, "an account")}`,
};

const ACTION_TAGS: Record<string, AuditTag> = {
  "advisory.create": { label: "Created", tone: "info" },
  "advisory.delete": { label: "Deleted", tone: "danger" },
  "advisory.pin": { label: "Pinned", tone: "success" },
  "advisory.unpin": { label: "Unpinned", tone: "neutral" },
  "advisory.update": { label: "Updated", tone: "info" },
  "advisory_source.add": { label: "Added", tone: "success" },
  "advisory_source.remove": { label: "Removed", tone: "warning" },
  "advisory_source.update": { label: "Updated", tone: "info" },
  "auth.auto_lock": { label: "Locked", tone: "danger" },
  "auth.change_password": { label: "Password changed", tone: "info" },
  "auth.sign_in": { label: "Signed in", tone: "success" },
  "auth.sign_out": { label: "Signed out", tone: "neutral" },
  "capacity.correct": { label: "Capacity updated", tone: "info" },
  "emergency_number.add": { label: "Added", tone: "success" },
  "emergency_number.remove": { label: "Removed", tone: "warning" },
  "emergency_number.reorder": { label: "Reordered", tone: "info" },
  "emergency_number.update": { label: "Updated", tone: "info" },
  "place.approve": { label: "Approved", tone: "success" },
  "place.delete": { label: "Deleted", tone: "danger" },
  "place.edit": { label: "Edited", tone: "info" },
  "place.purge": { label: "Purged", tone: "neutral" },
  "place.reject": { label: "Rejected", tone: "danger" },
  "place.remove": { label: "Removed", tone: "warning" },
  "place.restore": { label: "Restored", tone: "success" },
  "report.block_expired": { label: "Block expired", tone: "warning" },
  "report.mark_false": { label: "Marked false", tone: "warning" },
  "report.phone_blocked": { label: "Phone blocked", tone: "danger" },
  "report.phone_unblocked": { label: "Phone unblocked", tone: "success" },
  "report.purge": { label: "Purged", tone: "neutral" },
  "report.release": { label: "Released", tone: "neutral" },
  "report.resolve": { label: "Resolved", tone: "success" },
  "report.take": { label: "Took", tone: "success" },
  "report.verify": { label: "Verified", tone: "info" },
  "settings.contact_update": { label: "Updated", tone: "info" },
  "status.override": { label: "Overridden", tone: "warning" },
  "status.update": { label: "Updated", tone: "info" },
  "user.create": { label: "Created", tone: "success" },
  "user.lock": { label: "Locked", tone: "danger" },
  "user.remove": { label: "Removed", tone: "danger" },
  "user.reset_password": { label: "Password reset", tone: "info" },
  "user.role_migrated": { label: "Role updated", tone: "neutral" },
  "user.unlock": { label: "Unlocked", tone: "success" },
};

const DETAIL_LABELS: Record<string, string> = {
  after_days: "Expiry window",
  changed: "Changed",
  category: "Category",
  deleted: "Deleted",
  false_reports: "False reports",
  first_admin: "First Admin account",
  from: "From",
  from_status: "Previous status",
  lifted: "Blocks cleared",
  max_capacity: "Capacity",
  minutes: "Lock duration",
  number: "Number",
  organization: "Organization",
  other_sessions_ended: "Other sessions signed out",
  people_inside: "People inside",
  pinned: "Pinned",
  reason: "Reason",
  reports: "Reports",
  role: "Role",
  sessions_ended: "Sessions signed out",
  status: "Status",
  taken_over_from: "Taken over from",
  to: "To",
  to_status: "New status",
  was_handled_by: "Previously handled by",
  what_was_done: "Resolution",
  wrong_tries: "Failed attempts",
};

export function actionLabel(action: string): string {
  return action.split(".").map((part) => part.replaceAll("_", " ")).join(" · ");
}

export function actionTag(action: string): AuditTag {
  const knownTag = Object.prototype.hasOwnProperty.call(ACTION_TAGS, action) ? ACTION_TAGS[action] : undefined;
  if (knownTag) return knownTag;
  const verb = actionLabel(action).split(" · ").pop() ?? "Activity";
  return { label: verb.replace(/\b\w/g, (letter) => letter.toUpperCase()), tone: "neutral" };
}

export function actionSentence(entry: AuditEntry): string {
  const formatter = Object.prototype.hasOwnProperty.call(SENTENCES, entry.action) ? SENTENCES[entry.action] : undefined;
  const sentence = formatter
    ? formatter(entry)
    : [actorName(entry), actionLabel(entry.action), targetLabel(entry.action, entry.target)].filter(Boolean).join(" · ");
  return `${sentence.replace(/[.\s]+$/, "")}.`;
}

function detailLabel(key: string): string {
  return DETAIL_LABELS[key] ?? key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function detailValue(value: unknown, key: string): string | null {
  const safe = safeValue(value, key);
  if (typeof safe === "string") return safe.trim() || null;
  if (typeof safe === "number") {
    if (key === "minutes") return `${safe} minutes`;
    if (key === "after_days") return `${safe} days`;
    return String(safe);
  }
  if (typeof safe === "boolean") return safe ? "Yes" : "No";
  if (Array.isArray(safe)) {
    const values = safe.filter((item): item is string | number => typeof item === "string" || typeof item === "number");
    if (values.length) return values.join(", ");
    return safe.length ? `${safe.length} items` : null;
  }
  if (safe && typeof safe === "object") {
    const fields = Object.keys(safe).filter((field) => field !== "key").map(detailLabel);
    return fields.length ? fields.join(", ") : null;
  }
  return null;
}

export function auditDetailSummary(entry: AuditEntry): string {
  const omittedKeys = new Set(["after_report", "key", "kind", "old", "order", "places", "possible_duplicate_of", "was"]);
  const details = detailObject(entry);
  return Object.entries(details)
    .filter(([key]) => !omittedKeys.has(key))
    .map(([key, value]) => {
      if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) {
        if (key === "reports") return countPhrase(value, "report");
        if (key === "false_reports") return countPhrase(value, "false report");
        if (key === "deleted" && entry.action === "place.purge") return countPhrase(value, "facility deleted", "facilities deleted");
        if (key === "deleted" && entry.action === "report.purge") return countPhrase(value, "report deleted", "reports deleted");
        if (key === "lifted") return countPhrase(value, "block cleared", "blocks cleared");
        if (key === "sessions_ended" || key === "other_sessions_ended") return countPhrase(value, "session signed out", "sessions signed out");
      }
      const label = detailLabel(key);
      if (key === "new" && value && typeof value === "object" && !Array.isArray(value)) {
        const fields = Object.keys(value).filter((field) => field !== "key").map(detailLabel);
        return fields.length ? `Updated fields: ${fields.join(", ")}` : null;
      }
      const formatted = detailValue(value, key);
      return formatted ? `${label}: ${formatted}` : null;
    })
    .filter((line): line is string => line !== null)
    .join(" · ");
}

export interface AuditDayGroup {
  key: string;
  label: string;
  entries: AuditEntry[];
}

function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function groupAuditRows(entries: AuditEntry[]): AuditDayGroup[] {
  const now = new Date();
  const todayKey = localDayKey(now);
  const yesterdayKey = localDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups = new Map<string, AuditDayGroup>();

  for (const entry of entries) {
    const date = new Date(entry.created_at);
    const validDate = Number.isFinite(date.getTime());
    const key = validDate ? localDayKey(date) : "invalid-date";
    let group = groups.get(key);
    if (!group) {
      const label = !validDate
        ? "Date unavailable"
        : key === todayKey
          ? "Today"
          : key === yesterdayKey
            ? "Yesterday"
            : date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
      group = { key, label, entries: [] };
      groups.set(key, group);
    }
    group.entries.push(entry);
  }
  return [...groups.values()];
}

export function auditTime(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "Time unavailable";
}

function safeValue(value: unknown, key = ""): unknown {
  if (/password|token|secret|authorization|credential|phone_hash/i.test(key)) return "[hidden]";
  if (Array.isArray(value)) return value.map((item) => safeValue(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, safeValue(v, k)]));
  }
  if (typeof value === "string") {
    if (/^(super_admin|responder|dispatcher)$/i.test(value)) return "Admin";
    return value
      .replace(/\beyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}\b/g, "[hidden token]")
      .replace(/\b(access|refresh)[_-]?token\s*[:=]\s*\S+/gi, "$1=[hidden]")
      .replace(/\b(password|secret|authorization)\s*[:=]\s*\S+/gi, "$1=[hidden]")
      .replace(/\bphone:[a-f\d]{6,}\b/gi, "A phone");
  }
  return value;
}

export function targetLabel(action: string, target: string | null): string {
  if (!target) return "";
  if (action === "report.phone_blocked" || /^(?:blocked_phone|phone):/i.test(target)) return "A phone";
  const reportId = target.match(/^reports?:(\d+)/i)?.[1];
  if (reportId) return reference(Number(reportId));
  return target.replace(/\bphone:[a-f\d]{6,}\b/gi, "A phone");
}
