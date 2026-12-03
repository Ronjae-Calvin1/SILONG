import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { BlockedPhone } from "../api/types";
import Dialog from "./Dialog";
import { dateTime } from "./format";

const errorText = (e: unknown) => (e instanceof ApiError ? e.detail : "Can't connect. SILONG needs the internet. Check your connection and try again.");

// Handoff 2.8. The server never sends a phone ID or hash: a row is only a number, a date and a count.
export default function BlockedPhonesPanel() {
  const [rows, setRows] = useState<BlockedPhone[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [target, setTarget] = useState<{ row: BlockedPhone; number: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setRows(await api.getBlockedPhones());
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const reload = () => { setLoading(true); void load(); };

  const unblock = async () => {
    if (!target) return;
    setBusy(true);
    setDialogError("");
    try {
      const done = await api.unblockPhone(target.row.id);
      setTarget(null);
      setNotice(done.message);
      await load();
    } catch (e) {
      setDialogError(errorText(e)); // for example 404 "...It may already have been unblocked."
      if (e instanceof ApiError && (e.status === 404 || e.status === 409)) await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {notice && <p className="notice-ok content-message" role="status">{notice}</p>}
      {error && (
        <p className="notice-error content-message" role="alert">
          {error} <button className="link-btn" onClick={reload}>Try again</button>
        </p>
      )}
      <section className="panel content-panel">
        <div className="panel-head">
          <div>
            <h2>Blocked phones</h2>
            <p>A phone is blocked from sending reports after 3 false reports. The phone itself is never shown, only the order in this list.</p>
          </div>
          <button className="btn btn-outline" onClick={reload} disabled={loading}>Refresh</button>
        </div>
        {loading && !rows ? (
          <p className="empty">Loading…</p>
        ) : !rows ? null : rows.length === 0 ? (
          <p className="empty">No phones are blocked.</p>
        ) : (
          <table className="ptable blocked-table">
            <colgroup><col style={{ width: "10%" }} /><col style={{ width: "27%" }} /><col style={{ width: "16%" }} /><col style={{ width: "27%" }} /><col style={{ width: "20%" }} /></colgroup>
            <thead>
              <tr><th>#</th><th>Blocked</th><th>False reports</th><th>Ends</th><th>Action</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className="ptable-row">
                  <td>{i + 1}</td>
                  <td>{dateTime(r.blocked_at)}</td>
                  <td>{r.false_reports}</td>
                  <td>{r.expires_at ? dateTime(r.expires_at) : "Never ends by itself"}</td>
                  <td><button className="btn btn-sm btn-outline" onClick={() => { setDialogError(""); setTarget({ row: r, number: i + 1 }); }}>Unblock</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {target && (
        <Dialog title={`Unblock phone #${target.number}?`} onClose={() => !busy && setTarget(null)}>
          <p>This phone can send reports again. Its false-report count starts again at 0, so it needs 3 new false reports to be blocked again.</p>
          {dialogError && <p className="action-error" role="alert">{dialogError}</p>}
          <div className="dialog-buttons">
            <button className="btn btn-outline" disabled={busy} onClick={() => setTarget(null)}>{dialogError ? "Close" : "Cancel"}</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => void unblock()}>{busy ? "Unblocking…" : "Unblock"}</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
