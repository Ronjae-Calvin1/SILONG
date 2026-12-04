import { Icon } from "./icons";
// "Last checked" and a Refresh button, like the Weather tab. Shown once there is a list (or an empty one).
export function AlertsRefreshBar({ what, lastChecked, onRefresh, refreshing, refreshError }: { what: string; lastChecked: Date | null; onRefresh: () => void; refreshing: boolean; refreshError: string | null }) {
  const checked = lastChecked ? lastChecked.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" }) : "not yet";
  return (
    <>
      <div className="alerts-toolbar">
        <p className="weather-updated">Last checked: {checked}</p>
        <button className="weather-refresh" onClick={onRefresh} disabled={refreshing} aria-label={`Refresh ${what}`}>
          <Icon name="refresh" size={16} />
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      {refreshError && (
        <p className="weather-updated" role="status">
          Couldn't refresh: {refreshError} Showing the last list.
        </p>
      )}
    </>
  );
}
