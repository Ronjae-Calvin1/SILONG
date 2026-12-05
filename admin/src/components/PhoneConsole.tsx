import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { AdminReport, ContactSettings, Place } from "../api/types";
import { useAuth } from "../auth";
import { useFacilityUpdates } from "../facilityUpdates";
import { useLiveLocation } from "./useLiveLocation";
import logo from "../assets/silong-logo-white.png";
import Chips from "./Chips";
import LiveMap, { type Layers } from "./LiveMap";
import ReportActions from "./ReportActions";
import ReportCard from "./ReportCard";
import ReportDetails from "./ReportDetails";
import { distanceText, isOpen, placeText, reference, reportTitle } from "./format";
import PhonePlaces from "./PhonePlaces";
import { useReports, type Filter, type KindFilter } from "./useReports";
import MiniIcon from "./MiniIcon";
import PhonePageBar from "./PhonePageBar";
import ChangePasswordDialog from "./ChangePasswordDialog";
import ContentPage from "./ContentPage";
import AccountsPage from "./AccountsPage";
import AuditLogPanel from "./AuditLogPanel";

type Tab = "reports" | "map" | "places" | "more";
// "Same area" on the map card: other open reports this close (worked out here from the reports on the map;
// the server only groups hazards).
const SAME_AREA_M = 200;
// The distances on the reports follow the phone, but only after it moved this far (see `me` below).
const DISTANCE_UPDATE_M = 200;

function metresBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}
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

// "Juan Santos" -> "JS", "dimmy" -> "DI": the round badge on the More screen.
function initials(name: string): string {
  const words = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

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
  // The blue dot. It follows the phone every 25 m; `position` (sent for the distances) only every 200 m,
  // so walking around does not restart the report list again and again.
  const [me, setMe] = useState<{ latitude: number; longitude: number; heading?: number | null } | null>(null);
  const [shownAlertId, setShownAlertId] = useState<number | null>(null); // the alert already opened or closed
  const [contact, setContact] = useState<ContactSettings | null>(null);
  const [passwordDialog, setPasswordDialog] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false); // folded at first, every time the console opens
  const [locate, setLocate] = useState(0); // My location: each tap moves the map to the Admin
  const [locating, setLocating] = useState(false);
  const [locMessage, setLocMessage] = useState("");
  const [morePage, setMorePage] = useState<MorePage | null>(null); // null = the More list

  // The map tab always shows every open report; the Reports tab follows its type tab and status chip.
  const listFilter: Filter = tab === "map" ? "all" : filter;
  const listKind: KindFilter = tab === "map" ? "all" : kind;
  const { items, loaded, summary, tabCounts, seenReportIds, markRead, newHelp, error, apply, refresh } = useReports(listFilter, position, listKind);
  const { newCount: facilityNews } = useFacilityUpdates(); // a blue dot on Facilities: statuses not opened yet

  useEffect(() => {
    api.getPlaces().then(setPlaces).catch(() => undefined);
  }, []);

  // Send the Admin's position (for distance) only when the browser allows it.
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const here = { latitude: Number(p.coords.latitude.toFixed(4)), longitude: Number(p.coords.longitude.toFixed(4)) };
        setPosition(here);
        setMe((prev) => ({ ...here, heading: prev?.heading ?? null }));
      },
      () => undefined,
      { maximumAge: 60_000, timeout: 10_000 },
    );
  }, []);

  useEffect(() => {
    if (tab !== "more") return;
    api.getContactSettings().then(setContact).catch(() => setContact(null));
  }, [tab]);

  useLiveLocation(me !== null, me, (p) => {
    setMe((prev) => ({ ...p, heading: p.heading ?? prev?.heading ?? null }));
    if (!position || metresBetween(position, p) >= DISTANCE_UPDATE_M) setPosition(p);
  });

  const detail: AdminReport | undefined = items.find((r) => r.id === detailId);
  const mapReport = items.find((r) => r.id === mapSelected);
  const sameArea = mapReport ? items.filter((r) => r.id !== mapReport.id && isOpen(r) && metresBetween(r, mapReport) <= SAME_AREA_M).length : 0;
  const mapDistance = mapReport ? distanceText(mapReport.distance_m) : null;
  const showAlert = newHelp !== null && newHelp.id !== shownAlertId;
  // Layer chip counts: the open help requests and hazards on the map (the map tab reads every open report).
  const layerCount = { reports: items.filter((r) => r.kind === "help").length, hazards: items.filter((r) => r.kind === "hazard").length };

  // My location: ask the browser again (the position may be old or missing), then move the map there.
  function findMe() {
    if (!("geolocation" in navigator)) {
      setLocMessage("This browser cannot share your location.");
      return;
    }
    setLocating(true);
    setLocMessage("");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const here = { latitude: Number(p.coords.latitude.toFixed(4)), longitude: Number(p.coords.longitude.toFixed(4)) };
        setPosition(here);
        setMe((prev) => ({ ...here, heading: prev?.heading ?? null }));
        setLocate((n) => n + 1);
        setLocating(false);
      },
      () => {
        setLocMessage("Turn on location to see where you are.");
        setLocating(false);
      },
      { maximumAge: 30_000, timeout: 10_000 },
    );
  }
  useEffect(() => {
    if (!locMessage) return;
    const timer = window.setTimeout(() => setLocMessage(""), 3500);
    return () => window.clearTimeout(timer);
  }, [locMessage]);

  // The red alert's Map button: show the new help request on the map, with its card open.
  function showAlertOnMap() {
    if (!newHelp) return;
    setShownAlertId(newHelp.id);
    setDetailId(null);
    setTab("map");
    markRead(newHelp.id);
    setMapSelected(newHelp.id);
  }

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
          <span className="alert-buttons">
            <button className="btn btn-white" onClick={showAlertOnMap}>
              Map
            </button>
            <button className="btn btn-white" onClick={openAlert}>
              Open
            </button>
          </span>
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
                  {k === "places" ? "Facilities" : k === "reports" ? `Help ${layerCount.reports}` : `Hazards ${layerCount.hazards}`}
                </button>
              ))}
            </div>
            <LiveMap reports={items} places={places} layers={layers} seenReportIds={seenReportIds} selectedId={mapSelected} onSelect={selectMapReport} zoomButtons={false} me={me ?? position} locate={locate} />
            {!mapReport && (
              <button className="locate-btn" aria-label="Show my location" title="My location" disabled={locating} onClick={findMe}>
                <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
                </svg>
              </button>
            )}
            {locMessage && (
              <p className="map-toast" role="status">
                {locMessage}
              </p>
            )}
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
              <section className="map-card" aria-label={`${mapReport.kind === "help" ? "Help request" : "Hazard"}: ${reportTitle(mapReport)}`}>
                <div className="card-top">
                  <span className={`card-kind kind-${mapReport.kind}`}>
                    <MiniIcon name={mapReport.kind === "help" ? "help" : "hazard"} />
                    {mapReport.kind === "help" ? "Needs help" : "Hazard"}
                  </span>
                  <span className="map-card-top-right">
                    <Chips r={mapReport} phone />
                    <button type="button" className="map-card-close" aria-label="Close" onClick={() => setMapSelected(null)}>
                      <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                        <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
                      </svg>
                    </button>
                  </span>
                </div>
                <strong className="card-title">{reportTitle(mapReport)}</strong>
                <dl className="map-card-info">
                  <div>
                    <dt>Location</dt>
                    <dd>{placeText(mapReport, places)}</dd>
                  </div>
                  {mapDistance && (
                    <div>
                      <dt>Distance</dt>
                      <dd>{mapDistance} from you</dd>
                    </div>
                  )}
                  <div>
                    <dt>Same area</dt>
                    <dd>{sameArea === 0 ? "No other reports" : `${sameArea} other report${sameArea === 1 ? "" : "s"}`} within {SAME_AREA_M} m</dd>
                  </div>
                  {mapReport.kind === "hazard" && (
                    <div>
                      <dt>Reports</dt>
                      <dd>
                        {mapReport.report_count} from {mapReport.phones} phone{mapReport.phones === 1 ? "" : "s"}
                      </dd>
                    </div>
                  )}
                  {mapReport.contacts[0] && (
                    <div>
                      <dt>Contact</dt>
                      <dd>{mapReport.contacts[0]}</dd>
                    </div>
                  )}
                </dl>
                <ReportActions
                  report={mapReport}
                  onDone={apply}
                  onStale={refresh}
                  grid
                  extra={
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
                  }
                />
              </section>
            )}
          </section>
        )}

        {tab === "places" && <PhonePlaces />}

        {tab === "more" && morePage !== null && (
          <section className="phone-more-page">
            <PhonePageBar title={MORE_PAGES.find((p) => p.id === morePage)?.label ?? "More"} backLabel="Back to More" onBack={() => setMorePage(null)} />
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
            <div className="me-profile">
              <span className="me-avatar" aria-hidden="true">
                {initials(user?.name ?? "")}
              </span>
              <span className="me-who">
                <strong>{user?.name}</strong>
                <small>Admin</small>
              </span>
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
          {facilityNews > 0 ? <i className="nav-new-dot" aria-label={`${facilityNews} new facility status updates`} /> : null}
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