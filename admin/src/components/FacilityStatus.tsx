import { useState, type ReactNode } from "react";
import type { Facility, FacilityType } from "../api/types";
import StatusHistory from "./StatusHistory";
import { centerTypeText, dateTime, RESOURCES, statusLabel, timeAgo, TYPE_LABEL } from "./format";

// The "On the map" part of Facilities, on the computer and the phone: a list to search and filter,
// and the status card of the facility the Admin opened.

export type TypeFilter = "all" | FacilityType;
export interface FacilityFilters {
  query: string;
  type: TypeFilter;
  attention: boolean; // only new, full, almost full or busy, and outdated ones
}

const TYPES: { id: TypeFilter; label: string; one: string }[] = [
  { id: "all", label: "All", one: "facility" },
  { id: "evacuation_center", label: "Evacuation centers", one: "evacuation center" },
  { id: "hospital", label: "Hospitals", one: "hospital" },
  { id: "clinic", label: "Clinics", one: "clinic" },
];

// Color of a status, the same meaning as the map pins. The word is always shown too.
function statusTone(status: string | undefined): "green" | "amber" | "red" | "grey" {
  if (status === "open") return "green";
  if (status === "almost_full" || status === "busy") return "amber";
  if (status === "full") return "red";
  return "grey";
}

const isOutdated = (f: Facility) => Boolean(f.status?.is_outdated ?? f.is_outdated);

function needsAttention(f: Facility, isNew: (f: Facility) => boolean): boolean {
  if (isNew(f)) return true;
  if (!f.status) return false;
  return ["full", "almost_full", "busy"].includes(f.status.status) || isOutdated(f);
}

function matchesQuery(f: Facility, q: string): boolean {
  if (!q) return true;
  const text = `${f.name} ${f.address ?? ""}`.toLowerCase();
  return text.includes(q);
}

// Newest status first; facilities with no status yet at the end, by name. With "Needs attention", new ones first.
function sortFacilities(list: Facility[], isNew: (f: Facility) => boolean, newFirst: boolean): Facility[] {
  const time = (f: Facility) => (f.status ? new Date(f.status.updated_at).getTime() : -Infinity);
  return [...list].sort(
    (a, b) =>
      (newFirst ? Number(isNew(b)) - Number(isNew(a)) : 0) ||
      time(b) - time(a) ||
      a.name.localeCompare(b.name),
  );
}

// The part of the name that matches the search, marked.
function Marked({ text, query }: { text: string; query: string }) {
  const at = query ? text.toLowerCase().indexOf(query) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  );
}

function statusLine(f: Facility): string {
  if (!f.status) return "No status yet";
  const who = f.status.source === "official" ? "Official" : "User";
  return isOutdated(f) ? `No update for ${timeAgo(f.status.updated_at).replace(" ago", "")}` : `${who} · ${timeAgo(f.status.updated_at)}`;
}

export function FacilityList({
  facilities,
  filters,
  onFilters,
  selectedId,
  onSelect,
  isNew,
}: {
  facilities: Facility[] | null; // null = still loading
  filters: FacilityFilters;
  onFilters: (next: FacilityFilters) => void;
  selectedId: number | null;
  onSelect: (f: Facility) => void;
  isNew: (f: Facility) => boolean;
}) {
  const q = filters.query.trim().toLowerCase();
  const all = facilities ?? [];
  const searched = all.filter((f) => matchesQuery(f, q) && (!filters.attention || needsAttention(f, isNew)));
  const ofType = (t: TypeFilter, list: Facility[]) => (t === "all" ? list : list.filter((f) => f.type === t));
  const shown = sortFacilities(ofType(filters.type, searched), isNew, filters.attention);
  const attentionCount = ofType(filters.type, all.filter((f) => matchesQuery(f, q) && needsAttention(f, isNew))).length;
  const typeInfo = TYPES.find((t) => t.id === filters.type) ?? TYPES[0];
  const elsewhere = filters.type !== "all" ? searched.length - shown.length : 0;
  const set = (patch: Partial<FacilityFilters>) => onFilters({ ...filters, ...patch });

  return (
    <div className="fac-list">
      <div className="fac-tools">
        <label className="fac-search">
          <span className="sr-only">Search a facility by name or address</span>
          <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4.5 4.5" />
          </svg>
          <input type="search" placeholder="Search a name or address" value={filters.query} onChange={(e) => set({ query: e.target.value })} />
          {filters.query && (
            <button type="button" className="fac-search-clear" aria-label="Clear the search" onClick={() => set({ query: "" })}>
              ×
            </button>
          )}
        </label>
        <div className="fac-chips" role="group" aria-label="Type of facility">
          {TYPES.map((t) => {
            const count = ofType(t.id, searched).length;
            const fresh = ofType(t.id, all).filter(isNew).length;
            const on = filters.type === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className={on ? "fac-chip is-on" : "fac-chip"}
                aria-pressed={on}
                aria-label={`${t.label}, ${count}${fresh ? `, ${fresh} new` : ""}`}
                onClick={() => set({ type: t.id })}
              >
                {t.label} <span className="fac-chip-n">{count}</span>
                {fresh > 0 && <span className="fac-new-n">{t.id === "all" ? `${fresh} new` : fresh}</span>}
              </button>
            );
          })}
        </div>
        <label className="fac-attention">
          <input type="checkbox" checked={filters.attention} onChange={(e) => set({ attention: e.target.checked })} />
          <span className="fac-switch" aria-hidden="true" />
          Needs attention
          <span className={attentionCount ? "fac-attention-n" : "fac-attention-n is-zero"}>{attentionCount}</span>
        </label>
        <p className="fac-help">Needs attention: new updates, full, almost full or busy, and no update for a long time.</p>
      </div>

      {facilities && shown.length > 0 && (
        <p className="fac-count">
          {shown.length} of {all.length} facilities
        </p>
      )}

      {!facilities && <p className="empty">Loading…</p>}
      {facilities && all.length === 0 && <p className="empty">No facilities on the map yet.</p>}
      {facilities && all.length > 0 && shown.length === 0 && (
        <div className="fac-empty">
          <strong>
            {q ? `No ${typeInfo.one} matches “${filters.query.trim()}”` : filters.attention ? `No ${typeInfo.one} needs attention` : `No ${typeInfo.one} on the map`}
          </strong>
          {elsewhere > 0 ? (
            <>
              <span>
                {elsewhere} other {elsewhere === 1 ? "facility matches" : "facilities match"}.
              </span>
              <button type="button" className="link-btn" onClick={() => set({ type: "all" })}>
                Search all types
              </button>
            </>
          ) : q ? (
            <>
              <span>Check the spelling, or search part of the name.</span>
              <button type="button" className="link-btn" onClick={() => set({ query: "" })}>
                Clear search
              </button>
            </>
          ) : null}
        </div>
      )}

      {shown.length > 0 && (
        <ul className="fac-rows">
          {shown.map((f) => {
            const fresh = isNew(f);
            const selected = f.id === selectedId;
            return (
              <li key={f.id}>
                <button
                  type="button"
                  className={`fac-row${selected ? " is-selected" : ""}${fresh ? " is-new" : ""}`}
                  aria-current={selected ? "true" : undefined}
                  onClick={() => onSelect(f)}
                >
                  <span className="fac-dot" aria-hidden="true" />
                  <span className="fac-row-text">
                    <span className="fac-row-name">
                      <Marked text={f.name} query={q} />
                      {fresh && <span className="sr-only"> (new update)</span>}
                    </span>
                    <span className={isOutdated(f) ? "fac-row-sub is-late" : "fac-row-sub"}>
                      {filters.type === "all" ? `${TYPE_LABEL[f.type] ?? f.type} · ` : ""}
                      {statusLine(f)}
                    </span>
                  </span>
                  <span className={`chip chip-${f.status ? statusTone(f.status.status) : "grey"}`}>{f.status ? statusLabel(f.status.status) : "No status"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// The status of one facility, big: status, who sent it, how full, what they have. History folded under a button.
export function FacilityStatusCard({ facility: f, historyVersion, actions, foot }: { facility: Facility; historyVersion: number; actions: ReactNode; foot: string }) {
  const [showHistory, setShowHistory] = useState(false);
  const s = f.status;
  const tone = statusTone(s?.status);
  const people = s?.people_inside ?? null;
  const max = f.max_capacity;
  const percent = people !== null && max ? Math.round((people / max) * 100) : null;
  const has = new Set(s?.resources ?? []);

  return (
    <div className="fac-card">
      <div className="fac-card-head">
        <h2>{f.name}</h2>
        <p>
          {TYPE_LABEL[f.type] ?? f.type}
          {f.type === "evacuation_center" && f.center_type ? ` · ${centerTypeText(f.center_type)}` : ""}
          {f.address ? ` · ${f.address}` : ""}
        </p>
      </div>

      <div className="fac-now">
        <span className={`fac-big fac-big-${s ? tone : "grey"}`}>{s ? statusLabel(s.status) : "No status yet"}</span>
        <span className="fac-now-who">
          {s ? (
            <>
              <strong className={s.source === "official" ? "fac-src-official" : undefined}>{s.source_label}</strong>
              <time dateTime={s.updated_at} title={dateTime(s.updated_at)}>
                {timeAgo(s.updated_at)} · {new Date(s.updated_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
              </time>
            </>
          ) : (
            "Nobody has sent a status for this facility yet."
          )}
        </span>
      </div>
      {isOutdated(f) && <p className="fac-late">This status is old. Ask someone at the facility to check, or fix it with Override.</p>}

      {f.type === "evacuation_center" && (
        <div className="fac-capacity">
          {percent !== null && max ? (
            <>
              <div className="fac-capacity-top">
                <strong>
                  {people} / {max} people
                </strong>
                <span>{percent}% full</span>
              </div>
              <div
                className="fac-bar"
                role="meter"
                aria-label="How full"
                aria-valuemin={0}
                aria-valuemax={max}
                aria-valuenow={people ?? 0}
                aria-valuetext={`${people} of ${max} people, ${percent}%`}
              >
                <span className={`fac-bar-fill fac-bar-${tone}`} style={{ width: `${Math.min(100, percent)}%` }} />
              </div>
            </>
          ) : (
            <p className="fac-capacity-none">{max ? `Capacity ${max} people · people inside not given` : "Capacity not known"}</p>
          )}
        </div>
      )}

      {/* What they have: evacuation centers only. A hospital or clinic shows its note alone. */}
      {s && f.type === "evacuation_center" && (
        <div className="fac-resources">
          <span className="field-label">What they have</span>
          <div className="chips fac-resource-chips">
            {RESOURCES.map((r) => (
              <span key={r} className={has.has(r) ? "chip chip-green" : "chip chip-grey fac-missing"}>
                <span aria-hidden="true">{has.has(r) ? "✓" : "✕"}</span> {r[0].toUpperCase() + r.slice(1)}
                <span className="sr-only">{has.has(r) ? ": yes" : ": not reported"}</span>
              </span>
            ))}
          </div>
          {s.note && <p className="fac-note">“{s.note}”</p>}
        </div>
      )}
      {s?.note && f.type !== "evacuation_center" && <p className="fac-note">“{s.note}”</p>}

      <div className="history-actions">{actions}</div>

      <button type="button" className="link-btn fac-history-toggle" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
        {showHistory ? "Hide history" : "Show history"}
      </button>
      {showHistory && <StatusHistory facilityId={f.id} version={`${historyVersion}-${s?.id ?? ""}`} />}
      <p className="history-foot">{foot}</p>
    </div>
  );
}

// "Last checked" and one Refresh button for every Facilities tab. The lists also refresh by themselves every minute.
export function PlacesRefresh({ checkedAt, refreshing, onRefresh }: { checkedAt: Date | null; refreshing: boolean; onRefresh: () => void }) {
  const time = checkedAt ? checkedAt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : null;
  return (
    <div className="places-refresh">
      <span className="places-checked" aria-live="polite">
        {refreshing ? "Checking…" : time ? `Last checked ${time}` : "Not checked yet"}
      </span>
      <button type="button" className="btn btn-sm btn-outline places-refresh-btn" disabled={refreshing} onClick={onRefresh}>
        <svg className={refreshing ? "is-spinning" : undefined} aria-hidden="true" focusable="false" viewBox="0 0 24 24">
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v5h-5" />
        </svg>
        {refreshing ? "Refreshing…" : "Refresh"}
      </button>
    </div>
  );
}
