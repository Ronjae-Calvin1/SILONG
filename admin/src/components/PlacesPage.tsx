import { useState } from "react";
import { api, ApiError } from "../api/client";
import type { Facility, PlaceAdmin, Removal } from "../api/types";
import { CapacityDialog, DeleteDialog, EditDialog, OverrideDialog, RejectDialog, RemoveDialog, type EditValues } from "./PlaceDialogs";
import { DuplicateBox, FacilityDetails, PlaceAdminDetails } from "./PlaceInfo";
import PlaceMap, { type MapPoint } from "./PlaceMap";
import StatusHistory from "./StatusHistory";
import { centerTypeText, dateTime, statusLabel, timeAgo, TYPE_LABEL } from "./format";
import { duplicateOther, usePlaces } from "./usePlaces";

type View = "pending" | "rejected" | "map" | "removed";

type DialogState =
  | { kind: "reject" | "remove" | "delete"; id: number; name: string }
  | { kind: "edit"; id: number; initial: EditValues; readOnly: { label: string; value: string }[]; unknownAddress: boolean }
  | { kind: "override" | "capacity"; place: Facility }
  | null;

const VIEWS: { id: View; label: string }[] = [
  { id: "pending", label: "Waiting for approval" },
  { id: "rejected", label: "Rejected" },
  { id: "map", label: "On the map" },
  { id: "removed", label: "Removed" },
];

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

// Desktop Places (handoff 2.3): added places to review, rejected ones, places on the map (status tools) and removed centers.
export default function PlacesPage() {
  const { lists, error, refresh } = usePlaces();
  const [view, setView] = useState<View>("pending");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [userOnly, setUserOnly] = useState(false);

  function choose(v: View, id: number | null = null) {
    setView(v);
    setSelectedId(id);
    setNotice("");
    setActionError("");
  }
  function select(id: number) {
    setSelectedId(id === selectedId ? null : id);
    setNotice("");
    setActionError("");
  }
  function done(message: string) {
    setDialog(null);
    setNotice(message);
    setActionError("");
    setHistoryVersion((n) => n + 1);
    refresh();
  }
  // Approve and Restore need no dialog: both can be undone (Remove, Reject).
  async function direct(fn: () => Promise<string>) {
    setBusy(true);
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
      setBusy(false);
    }
  }

  const counts: Record<View, number | null> = {
    pending: lists?.pending.length ?? null,
    rejected: lists?.rejected.length ?? null,
    map: lists?.onMap.length ?? null,
    removed: lists?.removed.length ?? null,
  };

  const q = search.trim().toLowerCase();
  const onMap = (lists?.onMap ?? [])
    .filter((f) => (!q || f.name.toLowerCase().includes(q)) && (!userOnly || f.status?.source === "user"))
    .sort((a, b) => a.name.localeCompare(b.name));

  const selPending = view === "pending" ? lists?.pending.find((p) => p.id === selectedId) : undefined;
  const selRejected = view === "rejected" ? lists?.rejected.find((p) => p.id === selectedId) : undefined;
  const selFacility = view === "map" ? lists?.onMap.find((f) => f.id === selectedId) : undefined;
  const selRemoved = view === "removed" ? lists?.removed.find((r) => r.id === selectedId) : undefined;
  const selAdmin = selPending ?? selRejected;

  const common = { onDone: done, onStale: refresh, onClose: () => setDialog(null) };

  return (
    <div className="places">
      <aside className="places-list">
        <div className="chip-row" role="group" aria-label="Which places">
          {VIEWS.map((v) => (
            <button key={v.id} className={v.id === view ? "pill pill-on" : "pill"} aria-pressed={v.id === view} onClick={() => choose(v.id)}>
              {v.label}
              {counts[v.id] !== null ? ` ${counts[v.id]}` : ""}
            </button>
          ))}
        </div>
        <p className="live-sub">
          {view === "pending" && "Added by users. Longest waiting first. Only the phone that added a place sees it until you approve it."}
          {view === "rejected" && "Only Admins see these. Approve brings one back; Delete for good removes it."}
          {view === "map" && "Every approved place, as the public map shows it. Pick one to fix its status."}
          {view === "removed" && "Hidden for everyone. Each one is kept for 30 days and can be restored until then."}{" "}
          <button className="link-btn" onClick={refresh}>
            Refresh
          </button>
        </p>

        {view === "map" && (
          <div className="list-tools">
            <input type="search" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search places by name" />
            <label className="check">
              <input type="checkbox" checked={userOnly} onChange={(e) => setUserOnly(e.target.checked)} />
              Only statuses reported by users
            </label>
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
          {!lists && !error && <p className="empty">Loading…</p>}
          {lists && view === "pending" && lists.pending.length === 0 && <p className="empty">No places are waiting for approval.</p>}
          {lists && view === "rejected" && lists.rejected.length === 0 && <p className="empty">No rejected places.</p>}
          {lists && view === "map" && onMap.length === 0 && <p className="empty">No places match.</p>}
          {lists && view === "removed" && lists.removed.length === 0 && <p className="empty">No removed centers.</p>}

          {lists &&
            (view === "pending" ? lists.pending : view === "rejected" ? lists.rejected : []).map((p) => (
              <button key={p.id} className={`row${p.id === selectedId ? " row-selected" : ""}`} onClick={() => select(p.id)} aria-pressed={p.id === selectedId}>
                <strong>{p.name}</strong>
                <span>
                  {p.barangay ?? "No barangay"} · {centerTypeText(p.center_type)} · {p.max_capacity} people
                </span>
                <span className="row-meta">
                  {view === "pending" ? `Sent ${timeAgo(p.submitted_at)}` : `Rejected ${timeAgo(p.reviewed_at ?? p.submitted_at)}`}
                  {p.possible_duplicate && <em className="chip chip-yellow">Possible duplicate</em>}
                </span>
              </button>
            ))}
          {lists &&
            view === "map" &&
            onMap.map((f) => (
              <button key={f.id} className={`row${f.id === selectedId ? " row-selected" : ""}`} onClick={() => select(f.id)} aria-pressed={f.id === selectedId}>
                <strong>{f.name}</strong>
                <span>
                  {TYPE_LABEL[f.type] ?? f.type}
                  {f.status ? ` · ${statusLabel(f.status.status)} · ${f.status.source_label}` : " · No status yet"}
                </span>
              </button>
            ))}
          {lists &&
            view === "removed" &&
            lists.removed.map((r) => (
              <button key={r.id} className={`row${r.id === selectedId ? " row-selected" : ""}`} onClick={() => select(r.id)} aria-pressed={r.id === selectedId}>
                <strong>{r.name}</strong>
                <span>
                  Removed {timeAgo(r.removed_at)}
                  {r.removed_by ? ` by ${r.removed_by}` : ""}
                </span>
                <span className="row-meta">{daysLeftText(r)}</span>
              </button>
            ))}
        </div>
      </aside>

      <section className="places-detail" aria-live="polite">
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

        {lists && selAdmin && (
          <article className="place-card">
            <div className="card-top">
              <h2>{selAdmin.name}</h2>
              <span className={`chip ${selAdmin.approval_status === "rejected" ? "chip-grey" : "chip-yellow"}`}>
                {selAdmin.approval_status === "rejected" ? "Rejected" : "Waiting for approval"}
              </span>
            </div>
            <DuplicateBox place={selAdmin} lists={lists} onShow={(v, id) => choose(v, id)} />
            <PlaceMap points={adminPoints(selAdmin, duplicateOther(selAdmin, lists).point)} />
            <p className="map-key">
              <span className="pin pin-new-place" /> this place
              {selAdmin.possible_duplicate && (
                <>
                  <span className="pin pin-other" /> the possible duplicate
                </>
              )}
            </p>
            <PlaceAdminDetails p={selAdmin} />
            <div className="actions">
              <button className="btn btn-green" disabled={busy} onClick={() => direct(async () => (await api.approvePlace(selAdmin.id)).message ?? "Place approved.")}>
                {selAdmin.approval_status === "rejected" ? "Approve (put it on the map)" : "Approve"}
              </button>
              {selAdmin.approval_status === "pending" && (
                <button className="btn btn-danger" disabled={busy} onClick={() => setDialog({ kind: "reject", id: selAdmin.id, name: selAdmin.name })}>
                  Reject
                </button>
              )}
              <button className="btn btn-outline" disabled={busy} onClick={() => setDialog(editFromAdmin(selAdmin))}>
                Edit details
              </button>
              {selAdmin.approval_status === "rejected" && (
                <button className="btn btn-red" disabled={busy} onClick={() => setDialog({ kind: "delete", id: selAdmin.id, name: selAdmin.name })}>
                  Delete for good
                </button>
              )}
            </div>
          </article>
        )}

        {lists && selFacility && (
          <article className="place-card">
            <div className="card-top">
              <h2>{selFacility.name}</h2>
              <span className="chip chip-green">On the map</span>
            </div>
            <PlaceMap points={[{ latitude: selFacility.latitude, longitude: selFacility.longitude, label: selFacility.name }]} />
            <FacilityDetails f={selFacility} />
            <div className="actions">
              <button className="btn btn-primary" disabled={busy} onClick={() => setDialog({ kind: "override", place: selFacility })}>
                Fix status
              </button>
              {selFacility.type === "evacuation_center" && (
                <button className="btn btn-outline" disabled={busy} onClick={() => setDialog({ kind: "capacity", place: selFacility })}>
                  Correct capacity
                </button>
              )}
              {/* Only centers added through the app can be edited; the server says so (409) for any other. */}
              {selFacility.type === "evacuation_center" && selFacility.source === "user" && (
                <button className="btn btn-outline" disabled={busy} onClick={() => setDialog(editFromFacility(selFacility))}>
                  Edit details
                </button>
              )}
              {selFacility.type === "evacuation_center" && (
                <button className="btn btn-danger" disabled={busy} onClick={() => setDialog({ kind: "remove", id: selFacility.id, name: selFacility.name })}>
                  Remove
                </button>
              )}
            </div>
            <StatusHistory facilityId={selFacility.id} version={historyVersion} />
          </article>
        )}

        {lists && selRemoved && (
          <article className="place-card">
            <div className="card-top">
              <h2>{selRemoved.name}</h2>
              <span className="chip chip-grey">Removed</span>
            </div>
            <dl className="details">
              <div>
                <dt>Removed</dt>
                <dd>
                  {dateTime(selRemoved.removed_at)}
                  {selRemoved.removed_by ? ` by ${selRemoved.removed_by}` : ""}
                </dd>
              </div>
              <div>
                <dt>Deleted for good</dt>
                <dd>
                  {selRemoved.delete_after ? dateTime(selRemoved.delete_after) : "Not set"} ({daysLeftText(selRemoved)})
                </dd>
              </div>
            </dl>
            <div className="actions">
              <button
                className="btn btn-green"
                disabled={busy}
                onClick={() =>
                  direct(async () => {
                    const f = await api.restorePlace(selRemoved.id);
                    return `Restored. “${f.name}” is on the map again.`;
                  })
                }
              >
                Restore
              </button>
              <button className="btn btn-red" disabled={busy} onClick={() => setDialog({ kind: "delete", id: selRemoved.id, name: selRemoved.name })}>
                Delete for good
              </button>
            </div>
          </article>
        )}

        {!selAdmin && !selFacility && !selRemoved && <p className="empty places-pick">Pick a place on the left to see its details.</p>}
      </section>

      {dialog?.kind === "reject" && <RejectDialog {...common} id={dialog.id} name={dialog.name} />}
      {dialog?.kind === "remove" && <RemoveDialog {...common} id={dialog.id} name={dialog.name} />}
      {dialog?.kind === "delete" && <DeleteDialog {...common} id={dialog.id} name={dialog.name} />}
      {dialog?.kind === "edit" && <EditDialog {...common} id={dialog.id} initial={dialog.initial} readOnly={dialog.readOnly} unknownAddress={dialog.unknownAddress} />}
      {dialog?.kind === "override" && <OverrideDialog {...common} place={dialog.place} />}
      {dialog?.kind === "capacity" && <CapacityDialog {...common} place={dialog.place} />}
    </div>
  );
}

function adminPoints(p: PlaceAdmin, other: MapPoint | null): MapPoint[] {
  const own: MapPoint = { latitude: p.latitude, longitude: p.longitude, label: p.name };
  return other ? [own, other] : [own];
}

function daysLeftText(r: Removal): string {
  if (r.days_left === null) return "";
  if (r.days_left === 0) return "deleted at the next cleanup";
  return `${r.days_left} day${r.days_left === 1 ? "" : "s"} left`;
}
