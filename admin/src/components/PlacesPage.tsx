import { Fragment, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Facility, PlaceAdmin, Removal } from "../api/types";
import { CapacityDialog, DeleteDialog, EditDialog, OverrideDialog, RejectDialog, RemoveDialog, type EditValues } from "./PlaceDialogs";
import { DuplicateBox, PlaceAdminDetails } from "./PlaceInfo";
import PlaceMap, { type MapPoint } from "./PlaceMap";
import StatusHistory from "./StatusHistory";
import { centerTypeText, dateTime, distanceText, statusLabel, timeAgo, TYPE_LABEL } from "./format";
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

const TYPE_ORDER = ["evacuation_center", "hospital", "clinic"];

// Desktop Facilities tab, called "Places" in handoff 2.3, laid out like the admin console mockup: three panels.
// Left: Waiting for approval and Removed centers (tables, actions on every row), and Rejected (folded).
// Right: Status history of one place on the map, with Override latest and Correct capacity.
// Opening a row (its name, or Compare) shows the small map, the duplicate and every detail under it.
export default function PlacesPage() {
  const { lists, error, refresh } = usePlaces();
  const [openId, setOpenId] = useState<number | null>(null); // the waiting or rejected row that is opened
  const [showRejected, setShowRejected] = useState(false);
  const [historyId, setHistoryId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);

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

  // Status history: any place on the map. Until the Admin picks one, the first one whose latest status
  // was sent by a user (the ones most likely to need a fix), else the first one.
  const onMap = [...(lists?.onMap ?? [])].sort(
    (a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.name.localeCompare(b.name),
  );
  const chosen = onMap.find((f) => f.id === historyId) ?? onMap.find((f) => f.status?.source === "user") ?? onMap[0] ?? null;

  function showOther(view: "pending" | "map" | "removed", id: number) {
    if (view === "pending") setOpenId(id);
    if (view === "map") setHistoryId(id);
  }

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

      <div className="places-grid">
        <div className="places-col">
          {/* ---------------- Waiting for approval ---------------- */}
          <section className="panel" aria-labelledby="waiting-title">
            <header className="panel-head">
              <div>
                <h2 id="waiting-title">Waiting for approval</h2>
                <p>Added by users. Only the sender sees these until you approve.</p>
              </div>
              <button className="link-btn" onClick={refresh}>
                Refresh
              </button>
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

          {/* ---------------- Removed centers ---------------- */}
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

          {/* ---------------- Rejected (folded) ---------------- */}
          <section className="panel" aria-labelledby="rejected-title">
            <header className="panel-head">
              <div>
                <h2 id="rejected-title">
                  Rejected <span className="count">{lists ? lists.rejected.length : ""}</span>
                </h2>
                <p>Only Admins see these. Approve brings one back to the map.</p>
              </div>
              <button className="btn btn-sm btn-outline" aria-expanded={showRejected} onClick={() => setShowRejected((s) => !s)}>
                {showRejected ? "Hide" : "Show"}
              </button>
            </header>
            {showRejected && (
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
            )}
          </section>
        </div>

        {/* ---------------- Status history (right) ---------------- */}
        <aside className="panel history-panel" aria-labelledby="history-title">
          <header className="panel-head">
            <div>
              <h2 id="history-title">Status history</h2>
              <p>{chosen ? `${chosen.name} · ${TYPE_LABEL[chosen.type] ?? chosen.type}` : "Facilities on the map"}</p>
            </div>
          </header>
          <div className="history-body">
            <label className="field-label" htmlFor="history-place">
              Facility on the map
            </label>
            <select id="history-place" className="history-select" value={chosen?.id ?? ""} onChange={(e) => setHistoryId(Number(e.target.value))} disabled={!chosen}>
              {!chosen && <option value="">{lists ? "No facilities on the map" : "Loading…"}</option>}
              {TYPE_ORDER.map((t) => {
                const group = onMap.filter((f) => f.type === t);
                if (group.length === 0) return null;
                return (
                  <optgroup key={t} label={`${TYPE_LABEL[t]}s`}>
                    {group.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                        {f.status ? ` · ${statusLabel(f.status.status)}` : ""}
                        {f.status?.source === "user" ? " (user)" : ""}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>

            {chosen && (
              <>
                <p className="history-now">
                  {chosen.status ? (
                    <>
                      Now: <strong>{statusLabel(chosen.status.status)}</strong>
                      {chosen.status.people_inside != null && chosen.max_capacity != null ? ` · ${chosen.status.people_inside} / ${chosen.max_capacity} people` : ""}
                      {chosen.status.is_outdated ? " · outdated" : ""}
                    </>
                  ) : (
                    "No status yet"
                  )}
                  {chosen.type === "evacuation_center" && chosen.max_capacity != null && !chosen.status ? ` · capacity ${chosen.max_capacity}` : ""}
                </p>
                <StatusHistory facilityId={chosen.id} version={historyVersion} />
                <div className="history-actions">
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
                </div>
                <p className="history-foot">An override is added to the history. Nothing is erased, and your name is recorded.</p>
              </>
            )}
          </div>
        </aside>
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
