import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Facility, PlaceAdmin } from "../api/types";
import { useSummary } from "../summary";
import { useFacilityUpdates } from "../facilityUpdates";
import { CapacityDialog, DeleteDialog, EditDialog, OverrideDialog, RejectDialog, RemoveDialog, type EditValues } from "./PlaceDialogs";
import { DuplicateBox } from "./PlaceInfo";
import { FacilityList, FacilityStatusCard, PlacesRefresh, type FacilityFilters } from "./FacilityStatus";
import PhonePageBar from "./PhonePageBar";
import { centerTypeText, timeAgo } from "./format";
import { usePlaces } from "./usePlaces";

// The same four tabs as the computer Facilities tab.
type Tab = "map" | "waiting" | "removed" | "rejected";

type DialogState =
  | { kind: "reject"; id: number; name: string }
  | { kind: "edit"; id: number; initial: EditValues; readOnly: { label: string; value: string }[] }
  | { kind: "override"; place: Facility }
  | { kind: "capacity"; place: Facility }
  | { kind: "remove"; id: number; name: string }
  | { kind: "delete"; id: number; name: string }
  | null;

const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

// Phone Facilities (handoff 3.3): On the map, Waiting for approval, Removed and Rejected, like the computer.
// On the map is the list first; a tapped facility opens its status card full screen, with a back button.
// Editing the details of a facility already on the map stays on the computer.
export default function PhonePlaces() {
  const { lists, error, refresh: refreshLists, checkedAt, refreshing } = usePlaces();
  const { summary } = useSummary();
  const { isNew, markSeen, newCount, refreshUpdates } = useFacilityUpdates();
  const [tab, setTab] = useState<Tab>("map");
  const [filters, setFilters] = useState<FacilityFilters>({ query: "", type: "all", attention: false });
  const [dialog, setDialog] = useState<DialogState>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [historyId, setHistoryId] = useState<number | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);

  const refresh = () => {
    refreshLists();
    refreshUpdates();
  };

  function done(message: string) {
    setDialog(null);
    setNotice(message);
    setActionError("");
    setHistoryVersion((n) => n + 1);
    refresh();
  }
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
  const edit = (p: PlaceAdmin): DialogState => ({
    kind: "edit",
    id: p.id,
    initial: { name: p.name, address: p.address ?? "", barangay: p.barangay ?? "", contact: p.contact ?? "", note: p.note ?? "" },
    readOnly: [
      { label: "Type", value: centerTypeText(p.center_type) },
      { label: "Capacity", value: `${p.max_capacity} people` },
    ],
  });
  const approve = (p: PlaceAdmin) => direct(p.id, async () => (await api.approvePlace(p.id)).message ?? "Place approved.");

  // The facility the Admin opened. Its status counts as seen, also when a new one comes while it is open.
  const chosen = lists?.onMap.find((f) => f.id === historyId) ?? null;
  useEffect(() => {
    if (!chosen?.status) return;
    const timer = window.setTimeout(() => markSeen(chosen), 0); // nothing changes when it is already seen
    return () => window.clearTimeout(timer);
  }, [chosen, markSeen]);

  const tabs: { id: Tab; label: string; n: number | null; fresh?: boolean }[] = [
    { id: "map", label: "On the map", n: newCount || null, fresh: true },
    { id: "waiting", label: "Waiting", n: summary?.pending_places ?? lists?.pending.length ?? null },
    { id: "removed", label: "Removed", n: summary?.removed_centers ?? lists?.removed.length ?? null },
    { id: "rejected", label: "Rejected", n: lists?.rejected.length ?? null },
  ];
  const common = { onDone: done, onStale: refresh, onClose: () => setDialog(null) };

  return (
    <section className="phone-places">
      <div className="report-tabs places-tabs" role="group" aria-label="Which facilities">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={t.id === tab ? "report-tab is-active" : "report-tab"}
            aria-pressed={t.id === tab}
            aria-label={t.n ? `${t.label}, ${t.n}${t.fresh ? " new" : ""}` : t.label}
            onClick={() => (setTab(t.id), setHistoryId(null), setNotice(""), setActionError(""))}
          >
            {t.label}
            {t.n ? (
              <span className={t.fresh ? "report-tab-count fac-new-n" : "report-tab-count"} aria-hidden="true">
                {t.n}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      <p className="live-sub">
        {tab === "waiting" && "Waiting for approval · longest waiting first."}
        {tab === "removed" && "Removed centers, kept 30 days."}
        {tab === "rejected" && "Only Admins see these. Approve brings one back to the map."}
        {tab === "map" && "Newest status first. A blue dot is a status you have not opened yet."}
      </p>
      <PlacesRefresh checkedAt={checkedAt} refreshing={refreshing} onRefresh={refresh} />
      {notice && (
        <p className="notice-ok" role="status">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="action-error phone-error" role="alert">
          {actionError}
        </p>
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

        {/* ---------- Waiting for approval ---------- */}
        {lists && tab === "waiting" && lists.pending.length === 0 && <p className="empty">No facilities are waiting for approval.</p>}
        {lists &&
          tab === "waiting" &&
          lists.pending.map((p) => (
            <article key={p.id} className="pcard">
              <strong className="card-title">{p.name}</strong>
              <span className="card-place">
                {p.barangay ?? "No barangay"} · {centerTypeText(p.center_type)} · {p.max_capacity} people
              </span>
              <span className="card-place">
                Sent {timeAgo(p.submitted_at)} ·{" "}
                <a href={mapsLink(p.latitude, p.longitude)} target="_blank" rel="noopener noreferrer">
                  See location
                </a>
              </span>
              {p.contact && <span className="card-place">Contact (Admins only): {p.contact}</span>}
              {p.note && <span className="card-place">“{p.note}”</span>}
              <DuplicateBox place={p} lists={lists} />
              <div className="actions actions-grid">
                <button className="btn btn-green" disabled={busyId === p.id} onClick={() => approve(p)}>
                  Approve
                </button>
                <button className="btn btn-danger" disabled={busyId === p.id} onClick={() => setDialog({ kind: "reject", id: p.id, name: p.name })}>
                  Reject
                </button>
                <button className="btn btn-outline" disabled={busyId === p.id} onClick={() => setDialog(edit(p))}>
                  Edit
                </button>
              </div>
            </article>
          ))}

        {/* ---------- Removed centers ---------- */}
        {lists && tab === "removed" && lists.removed.length === 0 && <p className="empty">No removed centers.</p>}
        {lists &&
          tab === "removed" &&
          lists.removed.map((r) => (
            <article key={r.id} className="pcard pcard-grey">
              <strong className="card-title">{r.name}</strong>
              <span className="card-place">
                Removed {timeAgo(r.removed_at)}
                {r.removed_by ? ` by ${r.removed_by}` : ""}
                {r.days_left !== null ? ` · ${r.days_left} day${r.days_left === 1 ? "" : "s"} left` : ""}
              </span>
              <div className="actions actions-grid">
                <button
                  className="btn btn-green"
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
                <button className="btn btn-danger" disabled={busyId === r.id} onClick={() => setDialog({ kind: "delete", id: r.id, name: r.name })}>
                  Delete now
                </button>
              </div>
            </article>
          ))}

        {/* ---------- Rejected ---------- */}
        {lists && tab === "rejected" && lists.rejected.length === 0 && <p className="empty">No rejected facilities.</p>}
        {lists &&
          tab === "rejected" &&
          lists.rejected.map((p) => (
            <article key={p.id} className="pcard pcard-red">
              <strong className="card-title">{p.name}</strong>
              <span className="card-place">{p.reject_reason ? `Reason: ${p.reject_reason}` : "No reason given"}</span>
              <span className="card-place">
                Rejected {p.reviewed_at ? timeAgo(p.reviewed_at) : "–"}
                {p.reviewed_by ? ` by ${p.reviewed_by}` : ""} ·{" "}
                <a href={mapsLink(p.latitude, p.longitude)} target="_blank" rel="noopener noreferrer">
                  See location
                </a>
              </span>
              <div className="actions actions-grid">
                <button className="btn btn-green" disabled={busyId === p.id} onClick={() => approve(p)}>
                  Approve
                </button>
                <button className="btn btn-danger" disabled={busyId === p.id} onClick={() => setDialog({ kind: "delete", id: p.id, name: p.name })}>
                  Delete now
                </button>
              </div>
            </article>
          ))}

        {/* ---------- On the map ---------- */}
        {lists && tab === "map" && !chosen && (
          <FacilityList facilities={lists?.onMap ?? null} filters={filters} onFilters={setFilters} selectedId={null} onSelect={(f) => (setHistoryId(f.id), markSeen(f))} isNew={isNew} />
        )}
        {lists && tab === "map" && chosen && (
          <>
            <PhonePageBar title="Facility status" backLabel="Back to the facilities" onBack={() => setHistoryId(null)} />
            <article className="pcard history-card">
              <FacilityStatusCard
                facility={chosen}
                historyVersion={historyVersion}
                foot="A fix is added to the history. Nothing is erased, and your name is recorded. Editing the details is on the computer."
                actions={
                  <div className="actions actions-grid">
                    <button className="btn btn-primary" onClick={() => setDialog({ kind: "override", place: chosen })}>
                      Fix the status
                    </button>
                    {chosen.type === "evacuation_center" && (
                      <button className="btn btn-outline" onClick={() => setDialog({ kind: "capacity", place: chosen })}>
                        Correct capacity
                      </button>
                    )}
                    {chosen.type === "evacuation_center" && (
                      <button className="btn btn-danger" onClick={() => setDialog({ kind: "remove", id: chosen.id, name: chosen.name })}>
                        Remove
                      </button>
                    )}
                  </div>
                }
              />
            </article>
          </>
        )}
      </div>

      {dialog?.kind === "reject" && <RejectDialog {...common} id={dialog.id} name={dialog.name} />}
      {dialog?.kind === "edit" && <EditDialog {...common} id={dialog.id} initial={dialog.initial} readOnly={dialog.readOnly} />}
      {dialog?.kind === "override" && <OverrideDialog {...common} place={dialog.place} />}
      {dialog?.kind === "capacity" && <CapacityDialog {...common} place={dialog.place} />}
      {dialog?.kind === "remove" && <RemoveDialog {...common} id={dialog.id} name={dialog.name} />}
      {dialog?.kind === "delete" && <DeleteDialog {...common} id={dialog.id} name={dialog.name} />}
    </section>
  );
}
