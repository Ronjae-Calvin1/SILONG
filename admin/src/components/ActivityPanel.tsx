import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { MyActivity } from "../api/types";
import { actionLabel, safeDetail, targetLabel } from "./activityUtils";

export function ActivityPanel({ signinNote = false }: { signinNote?: boolean }) {
  const [data, setData] = useState<MyActivity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = async () => {
    setError("");
    try { setData(await api.getMyActivity()); }
    catch (e) { setError(e instanceof ApiError ? e.detail : "Can't connect. SILONG needs the internet. Check your connection and try again."); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <section className="activity-panel" aria-label="My recent actions">
      <strong>{signinNote ? "My recent actions (sign-ins are not listed)" : "My recent actions"}</strong>
      {loading && !data && <p className="empty">Loading…</p>}
      {error && <p className="notice-error" role="alert">{error} <button className="link-btn" onClick={() => { setLoading(true); void load(); }}>Try again</button></p>}
      {data && <>
        <p className="activity-handled"><strong>Handled today:</strong> {data.handled_today}</p>
        {data.items.length === 0 ? <p className="empty">No recent actions yet.</p> : (
          <ul className="activity-list">
            {data.items.map((item) => <li key={item.id}>
              <span><strong>{actionLabel(item.action)}</strong>{targetLabel(item.action, item.target) && ` · ${targetLabel(item.action, item.target)}`}</span>
              <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
              {item.detail != null && <details><summary>Details</summary><pre>{safeDetail(item.detail)}</pre></details>}
            </li>)}
          </ul>
        )}
      </>}
    </section>
  );
}
