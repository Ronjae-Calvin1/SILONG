import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { StatusHistoryRow } from "../api/types";
import { dateTime, RESOURCES, statusLabel, timeAgo } from "./format";

// The main line of one history row, for example "Almost full · 85 / 100 people".
function headline(r: StatusHistoryRow): string {
  if (r.kind === "capacity") return `Capacity corrected to ${r.max_capacity ?? "?"} people`;
  let text = statusLabel(r.status);
  if (r.people_inside != null && r.max_capacity != null) text += ` · ${r.people_inside} / ${r.max_capacity} people`;
  else if (r.people_inside != null) text += ` · ${r.people_inside} people`;
  return text;
}

// Every row of a place's status history, newest first. `version` changes after an action or a new status, to read it again.
export default function StatusHistory({ facilityId, version }: { facilityId: number; version: number | string }) {
  const [rows, setRows] = useState<{ id: number; list: StatusHistoryRow[] } | null>(null);
  const [error, setError] = useState<{ id: number; detail: string } | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api
      .statusHistory(facilityId)
      .then((list) => {
        if (cancelled) return;
        setRows({ id: facilityId, list });
        setError(null);
      })
      .catch((e) => {
        if (!cancelled) setError({ id: facilityId, detail: e instanceof ApiError ? e.detail : "Could not load the history." });
      });
    return () => {
      cancelled = true;
    };
  }, [facilityId, version, retry]);

  const list = rows && rows.id === facilityId ? rows.list : null;
  const err = error && error.id === facilityId ? error.detail : "";

  if (err) {
    return (
      <p className="notice-error history-msg" role="alert">
        {err}{" "}
        <button className="link-btn" onClick={() => setRetry((n) => n + 1)}>
          Try again
        </button>
      </p>
    );
  }
  if (!list) return <p className="history-msg">Loading…</p>;
  if (list.length === 0) return <p className="history-msg">No status was sent for this place yet.</p>;

  return (
    <ol className="history-list">
      {list.map((r) => {
        const official = r.source === "official";
        const has = RESOURCES.filter((x) => r.resources.includes(x));
        return (
          <li key={r.id} className="history-item">
            <div className="history-item-top">
              <span className={official ? "chip chip-green" : "chip chip-grey"}>{r.kind === "capacity" ? "Capacity correction" : r.source_label}</span>
              <time dateTime={r.updated_at} title={dateTime(r.updated_at)}>
                {timeAgo(r.updated_at)}
              </time>
            </div>
            <strong>{headline(r)}</strong>
            {has.length > 0 && <span className="history-sub">Has {has.join(", ")}</span>}
            {r.note && <span className="history-sub">“{r.note}”</span>}
            {r.changed_by && <span className="history-sub">{r.changed_by}</span>}
          </li>
        );
      })}
    </ol>
  );
}
