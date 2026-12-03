import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { AdminReport, ContactSettings, Place } from "../api/types";
import { useAuth } from "../auth";
import logo from "../assets/silong-logo-white.png";
import Chips from "./Chips";
import LiveMap, { type Layers } from "./LiveMap";
import ReportActions from "./ReportActions";
import ReportCard from "./ReportCard";
import ReportDetails from "./ReportDetails";
import { distanceText, placeText, reference, reportTitle } from "./format";
import PhonePlaces from "./PhonePlaces";
import { useReports, type Filter, type KindFilter } from "./useReports";
import MiniIcon from "./MiniIcon";
import PhonePageBar from "./PhonePageBar";
import ChangePasswordDialog from "./ChangePasswordDialog";
import ContentPage from "./ContentPage";
import AccountsPage from "./AccountsPage";
import AuditLogPanel from "./AuditLogPanel";

type Tab = "reports" | "map" | "places" | "more";
// Report-type tabs, the same as the computer Live map.
const REPORT_TABS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "help", label: "Help requests" },
  { id: "hazard", label: "Hazards" },
];
// The pages under More: the same screens as the desktop Content and Accounts tabs.
type MorePage = "content" | "accounts" | "audit";
const MORE_PAGES: { id: MorePage; label: string; hint: string }[] = [
  { id: "content", label: "Content", hint: "Advisories, sources, emergency numbers, contact settings" },
  { id: "accounts", label: "Accounts", hint: "Admins and blocked phones" },
  { id: "audit", label: "Audit log", hint: "What each Admin did" },
];
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "mine", label: "Mine" },
  { id: "handling", label: "Handling" },
  { id: "resolved", label: "Resolved" },
];

function PhoneNavIcon({ name }: { name: Tab }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      {name === "reports" && (
        <>
          <rect x="5" y="3.5" width="14" height="17" rx="2" />
          <path d="M8 8h8M8 12h8M8 16h5" />
        </>
      )}
      {name === "map" && (
        <>
          <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
          <circle cx="12" cy="10" r="2.5" />
        </>
      )}
      {name === "places" && (
        <>
          <path d="M3 20.5h18M5 20.5V7l7-4 7 4v13.5" />
          <path d="M9 10h.01M15 10h.01M9 14h.01M15 14h.01" />
        </>
      )}
      {name === "more" && (
        <>
          <circle cx="5" cy="12" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="19" cy="12" r="1.5" />
        </>
      )}
    </svg>
  );
}

export default function PhoneConsole() {
  const { user, signOut } = useAuth();
  const [tab, setTab] = useState<Tab>("reports");
  const [filter, setFilter] = useState<Filter>("new");
  const [kind, setKind] = useState<KindFilter>("all");
  const [detailId, setDetailId] = useState<number | null>(null);
  const [mapSelected, setMapSelected] = useState<number | null>(null);
  const [layers, setLayers] = useState<Layers>({ reports: true, hazards: true, places: true, resolved: false });
  const [places, setPlaces] = useState<Place[]>([]);
  const [position, setPosition] = useState<{ latitude: number; longitude: number } | null>(null);
  const [shownAlertId, setShownAlertId] = useState<number | null>(null); // the alert already opened or closed
  const [contact, setContact] = useState<ContactSettings | null>(null);
  const [passwordDialog, setPasswordDialog] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false); // folded at first, every time the console opens
  const [morePage, setMorePage] = useState<MorePage | null>(null); // null = the More list

  // The map tab always shows every open report; the Reports tab follows its type tab and status chip.
  const listFilter: Filter = tab === "map" ? "all" : filter;
  const listKind: KindFilter = tab === "map" ? "all" : kind;
  const { items, loaded, summary, tabCounts, seenReportIds, markRead, newHelp, error, apply, refresh } = useReports(listFilter, position, listKind);

  useEffect(() => {
    api.getPlaces().then(setPlaces).catch(() => undefined);
  }, []);

  // Send the Admin's position (for distance) only when the browser allows it.
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setPosition({ latitude: Number(p.coords.latitude.toFixed(4)), longitude: Number(p.coords.longitude.toFixed(4)) }),
      () => undefined,
      { maximumAge: 60_000, timeout: 10_000 },
    );
  }, []);

  useEffect(() => {
    if (tab !== "more") return;
    api.getContactSettings().then(setContact).catch(() => setContact(null));
  }, [tab]);

  const detail: AdminReport | undefined = items.find((r) => r.id === detailId);
  const mapReport = items.find((r) => r.id === mapSelected);
  const showAlert = newHelp !== null && newHelp.id !== shownAlertId;

  function selectMapReport(id: number) {
    markRead(id);
    setMapSelected(id);
  }

  function openAlert() {
    if (!newHelp) return;
    setShownAlertId(newHelp.id);
    setTab("reports");
    setFilter("new");
    setKind("all");
    markRead(newHelp.id);
    setDetailId(newHelp.id);
  }

  // The summary counts every type, so the chip counts show only on the All tab (as on the computer).
  const allKinds = kind === "all";
  const counts: Record<string, number | null> = {
    all: allKinds && summary ? summary.new_reports + summary.being_handled : null,
    new: allKinds ? (summary?.new_reports ?? null) : null,
    mine: allKinds ? (summary?.mine ?? null) : null,
    handling: allKinds ? (summary?.being_handled ?? null) : null,
    resolved: null,
  };

  return (
    <div className="phone">
      <header className="phone-head">
        <img src={logo} alt="SILONG" />
        <span className="badge-admin">ADMIN</span>
        <span className="topbar-name">{user?.name}</span>
      </header>

      {showAlert && newHelp && (
        <div className="alert-red alert-phone" role="alert">
          <div>
            <strong>New: Needs help</strong>
            <span>
              {placeText(newHelp, places)}
              {distanceText(newHelp.distance_m) ? ` · ${distanceText(newHelp.distance_m)}` : ""} · just now
            </span>
          </div>
          <button className="btn btn-white" onClick={openAlert}>
            Open
          </button>
        </div>
      )}

      <main className="phone-main">
        {error && (
          <div className="notice-error" role="alert">
            {error.detail}{" "}
            <button className="link-btn" onClick={refresh}>
              Try again
            </button>
          </div>
        )}

        {tab === "reports" && detail && (
          <section className="phone-detail">
            <PhonePageBar title={`Report ${reference(detail.id)}`} backLabel="Back to reports" onBack={() => setDetailId(null)} />
            <LiveMap compact reports={[detail]} places={[]} layers={{ reports: true, hazards: true, resolved: true, places: false }} seenReportIds={seenReportIds} selectedId={detail.id} onSelect={() => undefined} />
            <div className="phone-detail-body">
              <div className="card-top">
                <span className={`card-kind kind-${detail.kind}`}>
                  <MiniIcon name={detail.kind === "help" ? "help" : "hazard"} />
                  {detail.kind === "help" ? "Needs help" : "Hazard"}
                </span>
                <Chips r={detail} phone />
              </div>
              <h1>{reportTitle(detail)}</h1>
              <ReportDetails r={detail} places={places} />
            </div>
            <ReportActions report={detail} onDone={apply} onStale={refresh} bar />
          </section>
        )}

        {tab === "reports" && !detail && (
          <>
            <div className="report-tabs" role="group" aria-label="Filter reports by type">
              {REPORT_TABS.map((t) => {
                const count = t.id === "all" ? undefined : tabCounts?.[t.id];
                return (
                  <button
                    key={t.id}
                    className={t.id === kind ? "report-tab is-active" : "report-tab"}
                    aria-pressed={t.id === kind}
                    aria-label={count === undefined ? t.label : `${t.label}, ${count} unread open reports`}
                    onClick={() => setKind(t.id)}
                  >
                    {t.label}
                    {count !== undefined && count > 0 && <span className="report-tab-count" aria-hidden="true">{count}</span>}
                  </button>
                );
              })}
            </div>
            <div className="chip-row chip-scroll" role="group" aria-label="Filter reports by status">
              {FILTERS.map((f) => (
                <button key={f.id} className={f.id === filter ? "pill pill-on" : "pill"} aria-pressed={f.id === filter} onClick={() => setFilter(f.id)}>
                  {f.label}
                  {counts[f.id] !== null ? ` ${counts[f.id]}` : ""}
                </button>
              ))}
            </div>
            <p className="live-sub">Help first · longest waiting first</p>
            <div className="cards">
              {items.map((r) => (
                <ReportCard
                  key={r.id}
                  report={r}
                  places={places}
                  unread={!seenReportIds.has(r.id)}
                  phone
                  onSelect={() => {
                    markRead(r.id);
                    setDetailId(r.id);
                  }}
                />
              ))}
              {loaded && items.length === 0 && !error && <p className="empty">No reports here right now.</p>}
              {!loaded && !error && <p className="empty">Loading…</p>}
            </div>
          </>
        )}

        {tab === "map" && (
          <section className="phone-map">
            <div className="layer-row" role="group" aria-label="Map layers">
              {(["reports", "hazards", "places"] as const).map((k) => (
                <button key={k} className={layers[k] ? "pill pill-dark" : "pill"} aria-pressed={layers[k]} onClick={() => setLayers((s) => ({ ...s, [k]: !s[k] }))}>
                  {k === "places" ? "Facilities" : k[0].toUpperCase() + k.slice(1)}
                </button>
              ))}
            </div>
            <LiveMap reports={items} places={places} layers={layers} seenReportIds={seenReportIds} selectedId={mapSelected} onSelect={selectMapReport} zoomButtons={false} />
            {/* Legend above the bottom bar: it opens upward, and it is hidden while a report card is open. */}
            {!mapReport && (
              <div className="phone-legend">
                <button className="phone-legend-toggle" aria-expanded={legendOpen} aria-controls="phone-legend-body" onClick={() => setLegendOpen((v) => !v)}>
                  Legend
                  <span aria-hidden="true">{legendOpen ? "▾" : "▴"}</span>
                </button>
                {legendOpen && (
                  <div className="phone-legend-body" id="phone-legend-body">
                    <p className="phone-legend-title">Reports</p>
                    <ul>
                      <li>
                        <span className="dot dot-help" /> Help request
                      </li>
                      <li>
                        <span className="dot dot-hazard" /> Hazard
                      </li>
                    </ul>
                    <p className="phone-legend-title">Facilities</p>
                    <ul className={layers.places ? undefined : "is-off"}>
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
                )}
              </div>
            )}
            {mapReport && (
              <div className="map-card">
                <div className="card-top">
                  <span className={`card-kind kind-${mapReport.kind}`}>{mapReport.kind === "help" ? "Needs help" : "Hazard"}</span>
                  <Chips r={mapReport} phone />
                </div>
                <strong className="card-title">{reportTitle(mapReport)}</strong>
                <div className="actions">
                  <ReportActions report={mapReport} onDone={apply} onStale={refresh} />
                  <button
                    className="btn btn-outline"
                    onClick={() => {
                      markRead(mapReport.id);
                      setDetailId(mapReport.id);
                      setTab("reports");
                    }}
                  >
                    Open
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {tab === "places" && <PhonePlaces />}

        {tab === "more" && morePage !== null && (
          <section className="phone-more-page">
            <button className="link-btn back" onClick={() => setMorePage(null)}>
              ← Back to More
            </button>
            {morePage === "content" && <ContentPage />}
            {morePage === "accounts" && <AccountsPage />}
            {morePage === "audit" && (
              <div className="content-page">
                <AuditLogPanel />
              </div>
            )}
          </section>
        )}

        {tab === "more" && morePage === null && (
          <section className="phone-me">
            <div className="me-card">
              <strong>{user?.name}</strong>
            </div>
            <div className="me-card">
              <strong>Signs out by itself</strong>
              <span>After {user?.idle_timeout_minutes ?? 30} minutes without use</span>
            </div>
            <div className="me-card">
              <strong>Call the control room</strong>
              {contact === null ? (
                <span>…</span>
              ) : contact.control_room_number ? (
                <a className="btn btn-outline" href={`tel:${contact.control_room_number.replace(/[^\d+*#]/g, "")}`}>
                  {contact.control_room_number}
                </a>
              ) : (
                <span>Number not set yet</span>
              )}
            </div>
            <ul className="more-list" aria-label="More admin pages">
              {MORE_PAGES.map((p) => (
                <li key={p.id}>
                  <button className="more-row" onClick={() => setMorePage(p.id)}>
                    <span>
                      <strong>{p.label}</strong>
                      <small>{p.hint}</small>
                    </span>
                    <span aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
            </ul>
            <button className="btn btn-outline" onClick={() => setPasswordDialog(true)}>Change password</button>
            <button className="btn btn-danger me-signout" onClick={signOut}>Sign out</button>
          </section>
        )}
      </main>

      <nav className="phone-nav" aria-label="Admin sections">
        <button className={tab === "reports" ? "on" : ""} aria-current={tab === "reports" ? "page" : undefined} onClick={() => (setTab("reports"), setDetailId(null))}>
          <PhoneNavIcon name="reports" />
          <span>Reports</span>
          {summary && summary.new_reports > 0 ? <em aria-label={`${summary.new_reports} new reports`}>{summary.new_reports}</em> : null}
        </button>
        <button className={tab === "map" ? "on" : ""} aria-current={tab === "map" ? "page" : undefined} onClick={() => setTab("map")}>
          <PhoneNavIcon name="map" />
          <span>Map</span>
        </button>
        <button className={tab === "places" ? "on" : ""} aria-current={tab === "places" ? "page" : undefined} onClick={() => setTab("places")}>
          <PhoneNavIcon name="places" />
          <span>Facilities</span>
          {summary && summary.pending_places > 0 ? <em aria-label={`${summary.pending_places} facilities waiting for approval`}>{summary.pending_places}</em> : null}
        </button>
        <button className={tab === "more" ? "on" : ""} aria-current={tab === "more" ? "page" : undefined} onClick={() => (setTab("more"), setMorePage(null))}>
          <PhoneNavIcon name="more" />
          <span>More</span>
        </button>
      </nav>
      {passwordDialog && <ChangePasswordDialog onClose={() => setPasswordDialog(false)} />}
    </div>
  );
}