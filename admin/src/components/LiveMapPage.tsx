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
  { id: "handling", label: "Being handled" },
  { id: "resolved", label: "Resolved" },
];
const KINDS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "help", label: "Help requests" },
  { id: "hazard", label: "Hazards" },
];

// Left panel = which reports you see (the list and the map pins together): Status and Type.
// Map corner = map-only extras: "Show facilities" and what each pin colour means.
export default function LiveMapPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const [kind, setKind] = useState<KindFilter>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showFacilities, setShowFacilities] = useState(true);
  const [showFilters, setShowFilters] = useState(true); // the Filters button hides or shows the chips
  const [showLegend, setShowLegend] = useState(true); // the Map box folds to just its title
  const [places, setPlaces] = useState<Place[]>([]);
  const { items, loaded, summary, newHelp, hasNewHelp, error, apply, refresh } = useReports(filter, null, kind);
  // The pins are the same reports as the list (Status and Type), so every report layer stays on.
  const layers = useMemo(() => ({ reports: true, hazards: true, resolved: true, places: showFacilities }), [showFacilities]);

  // Approved facilities: for the map and for the nearest name on a report. Public call, once.
  useEffect(() => {
    api.getPlaces().then(setPlaces).catch(() => undefined);
  }, []);

  // The badge counts are for every type (the summary has no per-type numbers), so they show only with Type "All".
  const counts = useMemo(
    () => ({
      all: summary && kind === "all" ? summary.new_reports + summary.being_handled : null,
      new: kind === "all" ? (summary?.new_reports ?? null) : null,
      handling: kind === "all" ? (summary?.being_handled ?? null) : null,
    }),
    [summary, kind],
  );

  const statusText = FILTERS.find((f) => f.id === filter)?.label ?? "All";
  const kindText = kind === "all" ? "All types" : (KINDS.find((k) => k.id === kind)?.label ?? "");

  function openAlert() {
    if (!newHelp) return;
    setFilter("all");
    setKind("all");
    setSelectedId(newHelp.id);
  }

  return (
    <div className="live">
      <aside className="live-list">
        <header className="live-head">
          <div>
            <h1>Reports</h1>
            <p>Most urgent first · refreshes every 10 s</p>
          </div>
          <button
            className={showFilters ? "filter-toggle is-open" : "filter-toggle"}
            aria-expanded={showFilters}
            aria-controls="report-filters"
            onClick={() => setShowFilters((v) => !v)}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 5h16l-6 7.5V19l-4 1.5v-8z" />
            </svg>
            Filters
            <span className="filter-chevron" aria-hidden="true">
              {showFilters ? "▴" : "▾"}
            </span>
          </button>
        </header>

        {!showFilters && (
          <p className="filter-summary">
            Showing: <strong>{statusText}</strong> · <strong>{kindText}</strong>
          </p>
        )}
        <div className="filter-block" id="report-filters" hidden={!showFilters}>
          <span className="filter-label" id="status-label">
            Status
          </span>
          <div className="chip-row" role="group" aria-labelledby="status-label">
            {FILTERS.map((f) => {
              const n = f.id === "all" ? counts.all : f.id === "new" ? counts.new : f.id === "handling" ? counts.handling : null;
              return (
                <button key={f.id} className={f.id === filter ? "pill pill-on" : "pill"} aria-pressed={f.id === filter} onClick={() => setFilter(f.id)}>
                  {f.label}
                  {n !== null ? ` ${n}` : ""}
                </button>
              );
            })}
          </div>
          <span className="filter-label" id="type-label">
            Type
          </span>
          <div className="chip-row" role="group" aria-labelledby="type-label">
            {KINDS.map((k) => (
              <button key={k.id} className={k.id === kind ? "pill pill-on" : "pill"} aria-pressed={k.id === kind} onClick={() => setKind(k.id)}>
                {k.label}
              </button>
            ))}
          </div>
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
            <ReportCard key={r.id} report={r} places={places} selected={r.id === selectedId} onSelect={() => setSelectedId(r.id === selectedId ? null : r.id)}>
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
        <LiveMap reports={items} places={places} layers={layers} selectedId={selectedId} onSelect={setSelectedId} />
      </section>
    </div>
  );
}