import type { Facility, MyReportItem } from "../types";
import { distanceKm, formatDistance, nearestFacility } from "./geo";
import { lastReportedText } from "./hazardText";
import type { NearbyState, Point } from "./useNearbyHazards";
import { Icon } from "./icons";
import "./HazardsNearMe.css";

type Props = {
  open: boolean;
  onToggle: () => void;
  state: NearbyState;
  onRetry: () => void;
  origin: Point | null;
  hasUserLocation: boolean;
  myReports: MyReportItem[]; // this phone's reports on the map (open, and Resolved for a short time)
  facilities: Facility[];
  now: number;
  onSelectHazard: (id: number) => void;
  onSelectMine: (id: number) => void;
};

// "Hazards near me": a row under the filter chips. Open, it lists the Verified hazards within 1 km.
// A hazard this phone reported is in the list once, marked "Your report".
export function HazardsNearMe({
  open,
  onToggle,
  state,
  onRetry,
  origin,
  hasUserLocation,
  myReports,
  facilities,
  now,
  onSelectHazard,
  onSelectMine,
}: Props) {
  const hazards = state.kind === "ready" ? state.hazards : [];
  const sorted = origin
    ? [...hazards].sort(
        (a, b) =>
          distanceKm(origin.lat, origin.lng, a.latitude, a.longitude) -
          distanceKm(origin.lat, origin.lng, b.latitude, b.longitude),
      )
    : hazards;
  const count = state.kind === "ready" ? String(hazards.length) : "…";
  const mineOf = new Map<number, MyReportItem>();
  myReports.forEach((r) => {
    if (r.hazard_id !== null && !mineOf.has(r.hazard_id)) mineOf.set(r.hazard_id, r);
  });
  const listed = new Set(hazards.map((h) => h.id));
  // Own reports that are not one of the rows above: help requests, hazards not verified yet, Resolved ones.
  const otherMine = myReports.filter((r) => r.hazard_id === null || !listed.has(r.hazard_id));

  return (
    <div className="hnm" data-open={open}>
      <button type="button" className="hnm-row" aria-expanded={open} aria-controls="hnm-list" onClick={onToggle}>
        <span className="hnm-row-icon" aria-hidden="true">
          !
        </span>
        <span className="hnm-row-label">Hazards near me</span>
        <span className="hnm-count" aria-label={`${count} verified hazards`}>
          {count}
        </span>
        <span className="hnm-chevron" aria-hidden="true">
          <Icon name="chevronDown" size={18} />
        </span>
      </button>

      {open && (
        <div className="hnm-panel" id="hnm-list">
          <p className="hnm-title">Hazards near you</p>
          <p className="hnm-sub">
            Checked by an Admin, within 1 km of {hasUserLocation ? "you" : "the middle of the map"}.
          </p>

          {state.kind === "loading" && <p className="hnm-empty">Loading hazards…</p>}
          {state.kind === "error" && (
            <div className="hnm-empty" role="alert">
              <p>Could not load hazards. Check your connection.</p>
              <button type="button" className="hnm-retry" onClick={onRetry}>
                Try again
              </button>
            </div>
          )}
          {state.kind === "ready" && sorted.length === 0 && (
            <p className="hnm-empty">No checked hazards within 1 km.</p>
          )}

          {sorted.length > 0 && (
            <ul className="hnm-items">
              {sorted.map((h) => {
                const near = nearestFacility(facilities, h.latitude, h.longitude);
                const km = origin ? distanceKm(origin.lat, origin.lng, h.latitude, h.longitude) : null;
                const own = mineOf.get(h.id);
                return (
                  <li key={h.id}>
                    <button
                      type="button"
                      className="hnm-item"
                      onClick={() => (own ? onSelectMine(own.id) : onSelectHazard(h.id))}
                    >
                      <span className="hnm-item-mark" aria-hidden="true">
                        ✓
                      </span>
                      <span className="hnm-item-text">
                        {own && <span className="hnm-own">Your report</span>}
                        <strong>{h.category ?? "Hazard"}</strong>
                        <small>
                          {km !== null && `${formatDistance(km)} away · `}
                          {near ? `Near ${near.name}` : "Approximate spot"}
                        </small>
                        <small>{lastReportedText(h.last_reported_at, h.report_count, now)}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {otherMine.length > 0 && (
            <>
              <p className="hnm-title hnm-title-mine">Your other reports on the map</p>
              <ul className="hnm-items">
                {otherMine.map((r) => (
                  <li key={r.id}>
                    <button type="button" className="hnm-item" data-kind={r.kind} onClick={() => onSelectMine(r.id)}>
                      <span className="hnm-item-mark" aria-hidden="true">
                        !
                      </span>
                      <span className="hnm-item-text">
                        <strong>{r.category ?? "Report"}</strong>
                        <small>
                          Your report · {r.kind === "help" ? "Help request" : "Hazard"} · {r.label}
                        </small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
