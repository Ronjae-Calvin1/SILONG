import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { AuditEntry } from "../api/types";
import { actionLabel, safeDetail, targetLabel } from "./activityUtils";

const PAGE_SIZE = 50;
type Filters = { action: string; actor: string; person: string; from: string; to: string };
const blank: Filters = { action: "", actor: "", person: "", from: "", to: "" };
const errorText = (e: unknown) => e instanceof ApiError ? e.detail : "Can't connect. SILONG needs the internet. Check your connection and try again.";

export default function AuditLogPanel() {
  const [form, setForm] = useState<Filters>(blank);
  const [filters, setFilters] = useState<Filters>(blank);
  const [rows, setRows] = useState<AuditEntry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (nextOffset: number, current: Filters) => {
    setLoading(true);
    setError("");
    try {
      const list = await api.getAuditLog({ ...current, limit: PAGE_SIZE, offset: nextOffset }, (response) => {
        const count = Number(response.headers.get("X-Total-Count"));
        setTotal(Number.isFinite(count) && count >= 0 ? count : 0);
      });
      setRows(list);
      setOffset(nextOffset);
    } catch (e) { setError(errorText(e)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(0, blank), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  const apply = () => { const next = { ...form }; setFilters(next); void load(0, next); };
  const retry = () => void load(offset, filters);
  const set = (key: keyof Filters, value: string) => setForm((old) => ({ ...old, [key]: value }));

  return <section className="panel content-panel audit-panel">
    <div className="panel-head"><div><h2>Audit log</h2><p>Admin actions, newest first.</p></div>
      <button className="btn btn-outline" onClick={retry} disabled={loading}>Refresh</button></div>
    <div className="audit-filters">
      {(["action", "actor", "person", "from", "to"] as const).map((key) => <label key={key} className="field">
        <span className="field-label">{key === "from" ? "From" : key === "to" ? "To" : key[0].toUpperCase() + key.slice(1)}</span>
        <input aria-label={key === "from" ? "From" : key === "to" ? "To" : key[0].toUpperCase() + key.slice(1)} type={key === "from" || key === "to" ? "date" : "text"} value={form[key]} onChange={(e) => set(key, e.target.value)} />
      </label>)}
      <button className="btn btn-primary" onClick={apply} disabled={loading}>Apply filters</button>
    </div>
    {error && <p className="notice-error" role="alert">{error} <button className="link-btn" onClick={retry}>Try again</button></p>}
    {loading && !rows && <p className="empty">Loading…</p>}
    {rows && !loading && rows.length === 0 && <p className="empty">No audit entries match these filters.</p>}
    {rows && rows.length > 0 && <>
      <p className="audit-count">{offset + 1} to {offset + rows.length} of {total}</p>
      <ol className="audit-list">
        {rows.map((row) => <li key={row.id}>
          <div className="audit-summary"><strong>{actionLabel(row.action)}</strong><span>{targetLabel(row.action, row.target)}</span></div>
          <div className="audit-meta">{row.actor_name} · <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString()}</time></div>
          {row.detail != null && <><p className="audit-detail-summary">{detailSummary(row.detail)}</p><details><summary>Raw JSON</summary><pre>{safeDetail(row.detail)}</pre></details></>}
        </li>)}
      </ol>
      <div className="audit-paging"><button className="btn btn-outline" disabled={loading || offset === 0} onClick={() => void load(Math.max(0, offset - PAGE_SIZE), filters)}>Previous</button>
        <button className="btn btn-outline" disabled={loading || offset + rows.length >= total} onClick={() => void load(offset + PAGE_SIZE, filters)}>Next</button></div>
    </>}
  </section>;
}

function detailSummary(value: unknown): string {
  const safe = safeDetail(value);
  if (!safe) return "No additional detail.";
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const safeValue = JSON.parse(safe);
    return Object.entries(safeValue as Record<string, unknown>)
      .map(([key, item]) => `${key.replaceAll("_", " ")}: ${typeof item === "string" ? item : JSON.stringify(item)}`).join(" · ") || "Additional detail hidden.";
  }
  return safe.replaceAll("{", "").replaceAll("}", "").replaceAll("[", "").replaceAll("]", "").replaceAll('"', "").slice(0, 240);
}
