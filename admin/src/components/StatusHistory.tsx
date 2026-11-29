import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { StatusHistoryRow } from "../api/types";
import { dateTime, KIND_LABEL, statusLabel } from "./format";

// Every row of a place's status history, newest first (desktop only). `version` changes after an action, to read it again.
export default function StatusHistory({ facilityId, version }: { facilityId: number; version: number }) {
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

  return (
    <section className="history">
      <h3>Status history</h3>
      {err && (
        <div className="notice-error" role="alert">
          {err}{" "}
          <button className="link-btn" onClick={() => setRetry((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}
      {!list && !err && <p className="empty">Loading…</p>}
      {list && list.length === 0 && <p className="empty">No status was sent for this place yet.</p>}
      {list && list.length > 0 && (
        <div className="history-scroll">
          <table className="history-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Kind</th>
                <th>Status</th>
                <th>People / capacity</th>
                <th>Note</th>
                <th>Who</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td>{dateTime(r.updated_at)}</td>
                  <td>{KIND_LABEL[r.kind] ?? r.kind}</td>
                  <td>{r.kind === "capacity" ? "" : statusLabel(r.status)}</td>
                  <td>
                    {r.people_inside ?? "–"} / {r.max_capacity ?? "–"}
                  </td>
                  <td>{r.note ?? ""}</td>
                  <td>
                    {r.source_label}
                    {r.changed_by ? ` · ${r.changed_by}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
