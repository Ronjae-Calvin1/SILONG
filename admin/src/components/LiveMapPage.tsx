import { useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import type { Place } from "../api/types";
import LiveMap from "./LiveMap";
import ReportActions from "./ReportActions";
import ReportCard from "./ReportCard";
import ReportDetails from "./ReportDetails";
import { placeText, reportTitle } from "./format";
import { useReports, type Filter, type KindFilter } from "./useReports";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "mine", label: "Mine" }, // being handled by you
  { id: "handling", label: "Being handled" },
  { id: "resolved", label: "Resolved" },
];
const REPORT_TABS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "help", label: "Help requests" },
  { id: "hazard", label: "Hazards" },
];

// The left-panel filters apply to both the list and the map.
// Map corner = map-only extras: "Show facilities" and what each pin colour means.
export default function LiveMapPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const [kind, setKind] = useState<KindFilter>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showFacilities, setShowFacilities] = useState(true);
  const [showLegend, setShowLegend] = useState(true); // the Map box folds to just its title
  const [places, setPlaces] = useState<Place[]>([]);
  const { items, loaded, summary, tabCounts, seenReportIds, markRead, newHelp, hasNewHelp, error, apply, refresh } = useReports(filter, null, kind);
  // The pins are the same reports as the list (Status and Type), so every report layer stays on.
  const layers = useMemo(() => ({ reports: true, hazards: true, resolved: true, places: showFacilities }), [showFacilities]);

  // Approved facilities: for the map and for the nearest name on a report. Public call, once.
  useEffect(() => {
    api.getPlaces().then(setPlaces).catch(() => undefined);
  }, []);

  // Status-chip counts come from the all-type summary, so hide them when a type tab narrows the list.
  const counts = useMemo(
    () => ({
      all: summary && kind === "all" ? summary.new_reports + summary.being_handled : null,
      new: kind === "all" ? (summary?.new_reports ?? null) : null,
      mine: kind === "all" ? (summary?.mine ?? null) : null,
      handling: kind === "all" ? (summary?.being_handled ?? null) : null,
    }),
    [summary, kind],
  );

  function selectReport(id: number) {
    markRead(id);
    setSelectedId(id);
  }

  function openAlert() {
    if (!newHelp) return;
    setFilter("all");
    setKind("all");
    markRead(newHelp.id);
    setSelectedId(newHelp.id);
  }

  return (
    <div className="live">
      <aside className="live-list">
        <header className="live-head">
          <div>
            <h1>Reports</h1>
            <p>Help requests first, then longest waiting · refreshes every 10 s</p>
          </div>
        </header>

        <div className="report-tabs" role="group" aria-label="Filter reports by type">
          {REPORT_TABS.map((tab) => {
            const count = tab.id === "all" ? undefined : tabCounts?.[tab.id];
            return (
              <button
                key={tab.id}
                className={tab.id === kind ? "report-tab is-active" : "report-tab"}
                aria-pressed={tab.id === kind}
                aria-label={count === undefined ? tab.label : `${tab.label}, ${count} unread open reports`}
                onClick={() => {
                  setSelectedId(null);
                  setKind(tab.id);
                }}
              >
                {tab.label}
                {count !== undefined && <span className="report-tab-count" aria-hidden="true">{count}</span>}
              </button>
            );
          })}
        </div>

        <div className="report-statuses chip-row" role="group" aria-label="Filter reports by status">
          {FILTERS.map((f) => {
            const n = f.id === "all" ? counts.all : f.id === "new" ? counts.new : f.id === "mine" ? counts.mine : f.id === "handling" ? counts.handling : null;
            return (
              <button key={f.id} className={f.id === filter ? "pill pill-on" : "pill"} aria-pressed={f.id === filter} onClick={() => setFilter(f.id)}>
                {f.label}
                {n !== null ? ` ${n}` : ""}
              </button>
            );
          })}
        </div>

        {hasNewHelp && (
          <div className="alert-red" role="alert">
            <div>
              <strong>Needs help</strong>
              <span>{newHelp ? `${reportTitle(newHelp)} · ${placeText(newHelp, places)}` : "A new help request is waiting."}</span>
            </div>
            {newHelp && (
              <button className="btn btn-white" onClick={openAlert}>
                Open
              </button>
            )}
          </div>
        )}
        {error && (
          <div className="notice-error" role="alert">
            {error.detail}{" "}
            <button className="link-btn" onClick={refresh}>
              Try again
            </button>
          </div>
        )}

        <div className="cards">
          {items.map((r) => (
            <ReportCard
              key={r.id}
              report={r}
              places={places}
              unread={!seenReportIds.has(r.id)}
              selected={r.id === selectedId}
              onSelect={() => {
                markRead(r.id);
                setSelectedId(r.id === selectedId ? null : r.id);
              }}
            >
              <div className="card-body">
                <ReportDetails r={r} places={places} />
                <ReportActions report={r} onDone={apply} onStale={refresh} />
              </div>
            </ReportCard>
          ))}
          {loaded && items.length === 0 && !error && <p className="empty">No reports here right now.</p>}
          {!loaded && !error && <p className="empty">Loading…</p>}
        </div>
      </aside>

      <section className={showLegend ? "live-map" : "live-map legend-closed"}>
        <div className="map-legend" role="group" aria-label="Map">
          <button className="legend-toggle" aria-expanded={showLegend} aria-controls="map-legend-body" onClick={() => setShowLegend((v) => !v)}>
            Map
            <span className="filter-chevron" aria-hidden="true">
              {showLegend ? "▴" : "▾"}
            </span>
          </button>
          <div className="legend-body" id="map-legend-body" hidden={!showLegend}>
            <ul>
              <li>
                <span className="dot dot-help" /> Help request
              </li>
              <li>
                <span className="dot dot-hazard" /> Hazard
              </li>
              <li>
                <span className="dot dot-closed" /> Resolved
              </li>
            </ul>
            <label className="check">
              <input type="checkbox" checked={showFacilities} onChange={(e) => setShowFacilities(e.target.checked)} />
              Show facilities
            </label>
            <ul className={showFacilities ? "facility-key" : "facility-key is-off"}>
              <li>
                <span className="dot-letter dot-evacuation_center" data-letter="E" /> Evacuation center
              </li>
              <li>
                <span className="dot-letter dot-hospital" data-letter="H" /> Hospital
              </li>
              <li>
                <span className="dot-letter dot-clinic" data-letter="C" /> Clinic
              </li>
            </ul>
          </div>
        </div>
        <LiveMap reports={items} places={places} layers={layers} seenReportIds={seenReportIds} selectedId={selectedId} onSelect={selectReport} reportPopup />
      </section>
    </div>
  );
}