import { Fragment, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Facility, PlaceAdmin, Removal } from "../api/types";
import { CapacityDialog, DeleteDialog, EditDialog, OverrideDialog, RejectDialog, RemoveDialog, type EditValues } from "./PlaceDialogs";
import { DuplicateBox, PlaceAdminDetails } from "./PlaceInfo";
import PlaceMap, { type MapPoint } from "./PlaceMap";
import { FacilityList, FacilityStatusCard, PlacesRefresh, type FacilityFilters } from "./FacilityStatus";
import { centerTypeText, dateTime, distanceText, timeAgo } from "./format";
import { useFacilityUpdates } from "../facilityUpdates";
import { useSummary } from "../summary";
import { duplicateOther, usePlaces } from "./usePlaces";

type DialogState =
  | { kind: "reject" | "remove" | "delete"; id: number; name: string }
  | { kind: "edit"; id: number; initial: EditValues; readOnly: { label: string; value: string }[]; unknownAddress: boolean }
  | { kind: "override" | "capacity"; place: Facility }
  | null;

const editFromAdmin = (p: PlaceAdmin): DialogState => ({
  kind: "edit",
  id: p.id,
  initial: { name: p.name, address: p.address ?? "", barangay: p.barangay ?? "", contact: p.contact ?? "", note: p.note ?? "" },
  readOnly: [
    { label: "Type", value: centerTypeText(p.center_type) },
    { label: "Capacity", value: `${p.max_capacity} people` },
    { label: "Location", value: `${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}` },
  ],
  unknownAddress: false,
});

const editFromFacility = (f: Facility): DialogState => ({
  kind: "edit",
  id: f.id,
  initial: { name: f.name, address: "", barangay: "", contact: f.contact ?? "", note: f.notes ?? "" },
  readOnly: [
    { label: "Saved address", value: f.address ?? "Not given" },
    { label: "Type", value: centerTypeText(f.center_type) },
    { label: "Capacity", value: f.max_capacity != null ? `${f.max_capacity} people` : "Not known" },
    { label: "Location", value: `${f.latitude.toFixed(5)}, ${f.longitude.toFixed(5)}` },
  ],
  unknownAddress: true,
});

function daysLeftText(r: Removal): string {
  if (r.days_left === null) return "–";
  if (r.days_left === 0) return "Today";
  return `${r.days_left} day${r.days_left === 1 ? "" : "s"}`;
}

type Tab = "map" | "pending" | "removed" | "rejected";

// Desktop Facilities tab, called "Places" in handoff 2.3, in four tabs:
// On the map: every facility (search, type chips, Needs attention, newest status first) and the status card of the
//   one the Admin opens, with Override latest, Correct capacity, Edit details, Remove and the folded history.
// Waiting for approval, Removed and Rejected: the tables as before. Opening a waiting or rejected row
// (its name, or Compare) shows the small map, the duplicate and every detail under it.
export default function PlacesPage() {
  const { lists, error, refresh: refreshLists, checkedAt, refreshing } = usePlaces();
  const { summary } = useSummary();
  const { isNew, markSeen, newCount, refreshUpdates } = useFacilityUpdates();
  const [tab, setTab] = useState<Tab>("map");
  const [filters, setFilters] = useState<FacilityFilters>({ query: "", type: "all", attention: false });
  const [openId, setOpenId] = useState<number | null>(null); // the waiting or rejected row that is opened
  const [historyId, setHistoryId] = useState<number | null>(null); // the facility on the map that is opened
  const [dialog, setDialog] = useState<DialogState>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);

  const refresh = () => {
    refreshLists();
    refreshUpdates();
  };

  function done(message: string) {
    setDialog(null);
    setOpenId(null); // the place has moved (approved, rejected, deleted...): close its row
    setNotice(message);
    setActionError("");
    setHistoryVersion((n) => n + 1);
    refresh();
  }
  // Approve and Restore need no dialog: both can be undone (Reject or Remove).
  async function direct(id: number, fn: () => Promise<string>) {
    setBusyId(id);
    setNotice("");
    setActionError("");
    try {
      done(await fn());
    } catch (e) {
      if (e instanceof ApiError) {
        setActionError(e.detail);
        if (e.status === 404 || e.status === 409) refresh();
      }
    } finally {
      setBusyId(null);
    }
  }
  const toggle = (id: number) => setOpenId((cur) => (cur === id ? null : id));
  const approve = (p: PlaceAdmin) => direct(p.id, async () => (await api.approvePlace(p.id)).message ?? "Place approved.");

  // The facility the Admin opened. Its status counts as seen, also when a new one comes while it is open.
  const chosen = lists?.onMap.find((f) => f.id === historyId) ?? null;
  useEffect(() => {
    if (!chosen?.status) return;
    const timer = window.setTimeout(() => markSeen(chosen), 0); // nothing changes when it is already seen
    return () => window.clearTimeout(timer);
  }, [chosen, markSeen]);

  function showOther(view: "pending" | "map" | "removed", id: number) {
    setTab(view);
    if (view === "pending") setOpenId(id);
    if (view === "map") setHistoryId(id);
  }

  const pendingCount = summary?.pending_places ?? lists?.pending.length ?? null;
  const tabs: { id: Tab; label: string; n: number | null; fresh?: boolean }[] = [
    { id: "map", label: "On the map", n: newCount || null, fresh: true },
    { id: "pending", label: "Waiting for approval", n: pendingCount || null },
    { id: "removed", label: "Removed", n: lists?.removed.length || null },
    { id: "rejected", label: "Rejected", n: lists?.rejected.length || null },
  ];

  const common = { onDone: done, onStale: refresh, onClose: () => setDialog(null) };

  function details(p: PlaceAdmin) {
    const other = lists ? duplicateOther(p, lists).point : null;
    const points: MapPoint[] = [{ latitude: p.latitude, longitude: p.longitude, label: p.name }];
    if (other) points.push(other);
    return (
      <div className="row-details">
        <div className="row-details-map">
          <PlaceMap points={points} />
          <p className="map-key">
            <span className="pin pin-new-place" /> this place
            {p.possible_duplicate && (
              <>
                <span className="pin pin-other" /> the possible duplicate
              </>
            )}
          </p>
        </div>
        <div className="row-details-info">
          {lists && <DuplicateBox place={p} lists={lists} onShow={showOther} />}
          <PlaceAdminDetails p={p} />
          <div className="actions">
            <button className="btn btn-sm btn-green" disabled={busyId === p.id} onClick={() => approve(p)}>
              {p.approval_status === "rejected" ? "Approve (put it on the map)" : p.possible_duplicate ? "Approve anyway" : "Approve"}
            </button>
            <button className="btn btn-sm btn-outline" onClick={() => setDialog(editFromAdmin(p))}>
              Edit details
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="places-page">
      {(notice || actionError || error) && (
        <div className="places-messages">
          {notice && (
            <p className="notice-ok" role="status">
              {notice}
            </p>
          )}
          {actionError && (
            <p className="action-error" role="alert">
              {actionError}
            </p>
          )}
          {error && (
            <p className="notice-error" role="alert">
              {error.detail}{" "}
              <button className="link-btn" onClick={refresh}>
                Try again
              </button>
            </p>
          )}
        </div>
      )}

      <div className="places-toolbar">
        <div className="report-tabs places-page-tabs" role="tablist" aria-label="Which facilities">
          {tabs.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === tab}
              className={x.id === tab ? "report-tab is-active" : "report-tab"}
              aria-label={x.n ? `${x.label}, ${x.n}${x.fresh ? " new" : ""}` : x.label}
              onClick={() => (setTab(x.id), setNotice(""), setActionError(""))}
            >
              {x.label}
              {x.n ? (
                <span className={x.fresh ? "report-tab-count fac-new-n" : "report-tab-count"} aria-hidden="true">
                  {x.fresh ? `${x.n} new` : x.n}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <PlacesRefresh checkedAt={checkedAt} refreshing={refreshing} onRefresh={refresh} />
      </div>

      {/* ---------------- On the map ---------------- */}
      {tab === "map" && (
        <div className="fac-layout">
          <section className="panel fac-list-panel" aria-labelledby="map-title">
            <header className="panel-head">
              <div>
                <h2 id="map-title">Facilities on the map</h2>
                <p>Newest status first. A blue dot is a status you have not opened yet.</p>
              </div>
            </header>
            <FacilityList
              facilities={lists?.onMap ?? null}
              filters={filters}
              onFilters={setFilters}
              selectedId={chosen?.id ?? null}
              onSelect={(f) => (setHistoryId(f.id), markSeen(f))}
              isNew={isNew}
            />
          </section>
          <aside className="panel fac-card-panel" aria-label="Status of the facility">
            {chosen ? (
              <FacilityStatusCard
                facility={chosen}
                historyVersion={historyVersion}
                foot="An override is added to the history. Nothing is erased, and your name is recorded."
                actions={
                  <>
                    <button className="btn btn-sm btn-outline" onClick={() => setDialog({ kind: "override", place: chosen })}>
                      Override latest
                    </button>
                    {chosen.type === "evacuation_center" && (
                      <button className="btn btn-sm btn-outline" onClick={() => setDialog({ kind: "capacity", place: chosen })}>
                        Correct capacity
                      </button>
                    )}
                    {/* Only centers added through the app can be edited; the server says so (409) for any other. */}
                    {chosen.type === "evacuation_center" && chosen.source === "user" && (
                      <button className="btn btn-sm btn-outline" onClick={() => setDialog(editFromFacility(chosen))}>
                        Edit details
                      </button>
                    )}
                    {chosen.type === "evacuation_center" && (
                      <button className="btn btn-sm btn-danger" onClick={() => setDialog({ kind: "remove", id: chosen.id, name: chosen.name })}>
                        Remove
                      </button>
                    )}
                  </>
                }
              />
            ) : (
              <p className="fac-pick">{lists ? "Choose a facility from the list to see its status." : "Loading…"}</p>
            )}
          </aside>
        </div>
      )}

      <div className="places-tab-body">
        {/* ---------------- Waiting for approval ---------------- */}
        {tab === "pending" && (
          <section className="panel" aria-labelledby="waiting-title">
            <header className="panel-head">
              <div>
                <h2 id="waiting-title">Waiting for approval</h2>
                <p>Added by users. Only the sender sees these until you approve.</p>
              </div>
            </header>
            <table className="ptable">
              <colgroup>
                <col />
                <col style={{ width: "14%" }} />
                <col style={{ width: "11%" }} />
                <col style={{ width: "13%" }} />
                <col style={{ width: "250px" }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Capacity</th>
                  <th>Sent</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {!lists && (
                  <tr>
                    <td colSpan={5} className="ptable-empty">
                      Loading…
                    </td>
                  </tr>
                )}
                {lists && lists.pending.length === 0 && (
                  <tr>
                    <td colSpan={5} className="ptable-empty">
                      No facilities are waiting for approval.
                    </td>
                  </tr>
                )}
                {lists?.pending.map((p) => {
                  const open = openId === p.id;
                  const dup = p.possible_duplicate;
                  return (
                    <Fragment key={p.id}>
                      <tr className={open ? "ptable-row is-open" : "ptable-row"} onClick={(e) => !(e.target as HTMLElement).closest("button, a") && toggle(p.id)}>
                        <td>
                          <button className="name-btn" aria-expanded={open} onClick={() => toggle(p.id)}>
                            <span className="name-chevron" aria-hidden="true">
                              {open ? "▾" : "▸"}
                            </span>
                            {p.name}
                          </button>
                          <span className="cell-sub">{p.barangay ? `Brgy. ${p.barangay.replace(/^(brgy\.?|barangay)\s*/i, "")}` : "No barangay"}</span>
                          {dup && (
                            <span className="cell-warn">
                              Possible duplicate: {distanceText(dup.distance_m)} from {dup.removed ? "a removed center" : dup.approval_status === "pending" ? "another waiting place" : "an existing center"}
                            </span>
                          )}
                        </td>
                        <td>{centerTypeText(p.center_type)}</td>
                        <td>{p.max_capacity}</td>
                        <td title={dateTime(p.submitted_at)}>{timeAgo(p.submitted_at)}</td>
                        <td>
                          <div className="row-actions">
                            {dup ? (
                              <button className="btn btn-sm btn-outline" aria-expanded={open} onClick={() => toggle(p.id)}>
                                {open ? "Close" : "Compare"}
                              </button>
                            ) : (
                              <>
                                <button className="btn btn-sm btn-green" disabled={busyId === p.id} onClick={() => approve(p)}>
                                  Approve
                                </button>
                                <button className="btn btn-sm btn-outline" onClick={() => setDialog(editFromAdmin(p))}>
                                  Edit
                                </button>
                              </>
                            )}
                            <button className="btn btn-sm btn-danger" onClick={() => setDialog({ kind: "reject", id: p.id, name: p.name })}>
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr className="ptable-open">
                          <td colSpan={5}>{details(p)}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        {/* ---------------- Removed centers ---------------- */}
        {tab === "removed" && (
          <section className="panel" aria-labelledby="removed-title">
            <header className="panel-head">
              <div>
                <h2 id="removed-title">Removed centers</h2>
                <p>Hidden for everyone. Kept for 30 days, then deleted. An Admin can delete one sooner.</p>
              </div>
            </header>
            <table className="ptable">
              <colgroup>
                <col />
                <col style={{ width: "22%" }} />
                <col style={{ width: "16%" }} />
                <col style={{ width: "250px" }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Removed by</th>
                  <th>Days left</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {!lists && (
                  <tr>
                    <td colSpan={4} className="ptable-empty">
                      Loading…
                    </td>
                  </tr>
                )}
                {lists && lists.removed.length === 0 && (
                  <tr>
                    <td colSpan={4} className="ptable-empty">
                      No removed centers.
                    </td>
                  </tr>
                )}
                {lists?.removed.map((r) => (
                  <tr key={r.id} className="ptable-row">
                    <td>
                      <strong className="cell-name">{r.name}</strong>
                      <span className="cell-sub">Removed {timeAgo(r.removed_at)}</span>
                    </td>
                    <td>{r.removed_by ?? "–"}</td>
                    <td>
                      <span className="chip chip-yellow" title={r.delete_after ? `Deleted on ${dateTime(r.delete_after)}` : undefined}>
                        {daysLeftText(r)}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          className="btn btn-sm btn-outline"
                          disabled={busyId === r.id}
                          onClick={() =>
                            direct(r.id, async () => {
                              const f = await api.restorePlace(r.id);
                              return `Restored. “${f.name}” is on the map again.`;
                            })
                          }
                        >
                          Restore
                        </button>
                        <button className="btn btn-sm btn-danger" onClick={() => setDialog({ kind: "delete", id: r.id, name: r.name })}>
                          Delete now
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* ---------------- Rejected ---------------- */}
        {tab === "rejected" && (
          <section className="panel" aria-labelledby="rejected-title">
            <header className="panel-head">
              <div>
                <h2 id="rejected-title">
                  Rejected <span className="count">{lists ? lists.rejected.length : ""}</span>
                </h2>
                <p>Only Admins see these. Approve brings one back to the map.</p>
              </div>
            </header>
            <table className="ptable">
              <colgroup>
                <col />
                <col style={{ width: "24%" }} />
                <col style={{ width: "250px" }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Rejected</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {lists && lists.rejected.length === 0 && (
                  <tr>
                    <td colSpan={3} className="ptable-empty">
                      No rejected facilities.
                    </td>
                  </tr>
                )}
                {lists?.rejected.map((p) => {
                  const open = openId === p.id;
                  return (
                    <Fragment key={p.id}>
                      <tr className={open ? "ptable-row is-open" : "ptable-row"} onClick={(e) => !(e.target as HTMLElement).closest("button, a") && toggle(p.id)}>
                        <td>
                          <button className="name-btn" aria-expanded={open} onClick={() => toggle(p.id)}>
                            <span className="name-chevron" aria-hidden="true">
                              {open ? "▾" : "▸"}
                            </span>
                            {p.name}
                          </button>
                          <span className="cell-sub">{p.reject_reason ? `Reason: ${p.reject_reason}` : "No reason given"}</span>
                        </td>
                        <td title={dateTime(p.reviewed_at)}>
                          {p.reviewed_at ? timeAgo(p.reviewed_at) : "–"}
                          {p.reviewed_by && <span className="cell-sub">by {p.reviewed_by}</span>}
                        </td>
                        <td>
                          <div className="row-actions">
                            <button className="btn btn-sm btn-green" disabled={busyId === p.id} onClick={() => approve(p)}>
                              Approve
                            </button>
                            <button className="btn btn-sm btn-danger" onClick={() => setDialog({ kind: "delete", id: p.id, name: p.name })}>
                              Delete now
                            </button>
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr className="ptable-open">
                          <td colSpan={3}>{details(p)}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}
      </div>

      {dialog?.kind === "reject" && <RejectDialog {...common} id={dialog.id} name={dialog.name} />}
      {dialog?.kind === "remove" && <RemoveDialog {...common} id={dialog.id} name={dialog.name} />}
      {dialog?.kind === "delete" && <DeleteDialog {...common} id={dialog.id} name={dialog.name} />}
      {dialog?.kind === "edit" && <EditDialog {...common} id={dialog.id} initial={dialog.initial} readOnly={dialog.readOnly} unknownAddress={dialog.unknownAddress} />}
      {dialog?.kind === "override" && <OverrideDialog {...common} place={dialog.place} />}
      {dialog?.kind === "capacity" && <CapacityDialog {...common} place={dialog.place} />}
    </div>
  );
}
