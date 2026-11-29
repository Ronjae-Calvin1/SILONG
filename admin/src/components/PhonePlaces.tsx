import { useState } from "react";
import { api, ApiError } from "../api/client";
import type { Facility, PlaceAdmin } from "../api/types";
import { useSummary } from "../summary";
import { EditDialog, OverrideDialog, RejectDialog, type EditValues } from "./PlaceDialogs";
import { DuplicateBox } from "./PlaceInfo";
import { centerTypeText, statusLabel, timeAgo } from "./format";
import { usePlaces } from "./usePlaces";

type Chip = "approval" | "fix" | "removed";

type DialogState =
  | { kind: "reject"; id: number; name: string }
  | { kind: "edit"; id: number; initial: EditValues; readOnly: { label: string; value: string }[] }
  | { kind: "override"; place: Facility }
  | null;

const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

// Phone Places (handoff 3.3), simpler than the computer: Approve, Reject and Edit; a quick status fix; Restore.
// Delete for good and the status history stay on the computer.
export default function PhonePlaces() {
  const { lists, error, refresh } = usePlaces();
  const { summary } = useSummary();
  const [chip, setChip] = useState<Chip>("approval");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  function done(message: string) {
    setDialog(null);
    setNotice(message);
    setActionError("");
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

  // "Looks wrong? Fix a status": the server has no such list, so it is built from the public list (statuses sent by users).
  const fixList = (lists?.onMap ?? []).filter((f) => f.status?.source === "user").sort((a, b) => a.name.localeCompare(b.name));
  const chips: { id: Chip; label: string; n: number | null }[] = [
    { id: "approval", label: "Approval", n: summary?.pending_places ?? lists?.pending.length ?? null },
    { id: "fix", label: "Fix a status", n: null },
    { id: "removed", label: "Removed", n: summary?.removed_centers ?? lists?.removed.length ?? null },
  ];
  const common = { onDone: done, onStale: refresh, onClose: () => setDialog(null) };

  return (
    <section className="phone-places">
      <div className="chip-row" role="group" aria-label="Which facilities">
        {chips.map((c) => (
          <button
            key={c.id}
            className={c.id === chip ? "pill pill-on" : "pill"}
            aria-pressed={c.id === chip}
            onClick={() => (setChip(c.id), setNotice(""), setActionError(""))}
          >
            {c.label}
            {c.n !== null ? ` ${c.n}` : ""}
          </button>
        ))}
      </div>
      <p className="live-sub">
        {chip === "approval" && "Longest waiting first."}
        {chip === "fix" && "Facilities whose latest status was sent by a user."}
        {chip === "removed" && "Kept 30 days. Delete for good is on the computer."}{" "}
        <button className="link-btn" onClick={refresh}>
          Refresh
        </button>
      </p>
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

        {lists && chip === "approval" && lists.pending.length === 0 && <p className="empty">No facilities are waiting for approval.</p>}
        {lists &&
          chip === "approval" &&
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
              <div className="actions">
                <button className="btn btn-green" disabled={busyId === p.id} onClick={() => direct(p.id, async () => (await api.approvePlace(p.id)).message ?? "Place approved.")}>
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

        {lists && chip === "fix" && fixList.length === 0 && <p className="empty">No statuses sent by users right now.</p>}
        {lists &&
          chip === "fix" &&
          fixList.map((f) => (
            <article key={f.id} className="pcard">
              <strong className="card-title">{f.name}</strong>
              <span className="card-place">
                {f.status ? `${statusLabel(f.status.status)} · ${timeAgo(f.status.updated_at)} · ${f.status.source_label}` : "No status yet"}
              </span>
              <div className="actions">
                <button className="btn btn-primary" onClick={() => setDialog({ kind: "override", place: f })}>
                  Fix
                </button>
              </div>
            </article>
          ))}

        {lists && chip === "removed" && lists.removed.length === 0 && <p className="empty">No removed centers.</p>}
        {lists &&
          chip === "removed" &&
          lists.removed.map((r) => (
            <article key={r.id} className="pcard">
              <strong className="card-title">{r.name}</strong>
              <span className="card-place">
                Removed {timeAgo(r.removed_at)}
                {r.removed_by ? ` by ${r.removed_by}` : ""}
                {r.days_left !== null ? ` · ${r.days_left} days left` : ""}
              </span>
              <div className="actions">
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
              </div>
            </article>
          ))}
      </div>

      {dialog?.kind === "reject" && <RejectDialog {...common} id={dialog.id} name={dialog.name} />}
      {dialog?.kind === "edit" && <EditDialog {...common} id={dialog.id} initial={dialog.initial} readOnly={dialog.readOnly} />}
      {dialog?.kind === "override" && <OverrideDialog {...common} place={dialog.place} />}
    </section>
  );
}
