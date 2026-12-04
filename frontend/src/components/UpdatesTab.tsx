import { AlertsRefreshBar } from "./AlertsRefreshBar";
import "./AlertsTabs.css";

export type UpdatesStatus = "loading" | "error" | "unavailable" | "empty" | "ready";

// What ONE update card needs to show. When the backend is connected,
// we convert its response into this shape.
export type UpdateItem = {
  id: string;
  organization: string; // e.g. "PAGASA"
  publishedAt: Date;
  summary: string;
  sourceUrl: string; // always required: every update must link to the original
  isOfficial: boolean; // true for government agencies (PAGASA, NDRRMC, ...)
};

type Props = {
  status: UpdatesStatus;
  errorMessage: string | null;
  updates?: UpdateItem[];
  lastChecked: Date | null; // null = never checked
  onRetry: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  refreshError: string | null;
};

function formatDateTime(d: Date): string {
  return d.toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// "PAGASA" -> "PA", "Batangas City DRRMO" -> "BC"
function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : name.trim().slice(0, 2);
  return letters.toUpperCase();
}

export function UpdatesTab({ status, errorMessage, updates = [], lastChecked, onRetry, onRefresh, refreshing, refreshError }: Props) {
  // The server already sends them in the right order: pinned first, then the newest first.
  return (
    <div className="updates-tab">
      {(status === "ready" || status === "empty") && (
        <AlertsRefreshBar what="updates" lastChecked={lastChecked} onRefresh={onRefresh} refreshing={refreshing} refreshError={refreshError} />
      )}

      {status === "loading" && (
        <div className="state-box" role="status">
          <strong>Loading updates…</strong>
        </div>
      )}

      {status === "error" && (
        <div className="state-box state-box-error" role="alert">
          <strong>Couldn't load updates</strong>
          <p>{errorMessage ?? "Something went wrong. Please try again."}</p>
          <button className="state-button" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}

      {status === "unavailable" && (
        <div className="state-box">
          <strong>Updates aren't connected yet</strong>
          <p>SILONG can't show updates right now. For the latest news, check the official pages.</p>
          <a className="state-link" href="https://www.pagasa.dost.gov.ph/" target="_blank" rel="noopener noreferrer">
            PAGASA ↗
          </a>
          <br />
          <a className="state-link" href="https://ndrrmc.gov.ph/" target="_blank" rel="noopener noreferrer">
            NDRRMC ↗
          </a>
        </div>
      )}

      {status === "empty" && (
        <div className="state-box">
          <strong>No recent updates</strong>
          <p>No local news or posts have been shared in SILONG right now.</p>
        </div>
      )}

      {status === "ready" && (
        <ul className="update-list">
          {updates.map((u) => (
            <li className="update-card" key={u.id}>
              <span className="update-avatar" aria-hidden="true">
                {initials(u.organization)}
              </span>
              <div className="update-body">
                <div className="update-head">
                  <strong className="update-org">{u.organization}</strong>
                  {u.isOfficial && <span className="warning-badge">Official</span>}
                </div>
                <p className="warning-meta">{formatDateTime(u.publishedAt)}</p>
                <p className="update-summary">{u.summary}</p>
                <a className="state-link" href={u.sourceUrl} target="_blank" rel="noopener noreferrer">
                  Read Original Source ↗
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="alerts-disclaimer">
        Updates are local news and social media posts shared by SILONG Admins. Always read the original source.{" "}
        <strong>Official advisories come first.</strong>
      </p>
    </div>
  );
}