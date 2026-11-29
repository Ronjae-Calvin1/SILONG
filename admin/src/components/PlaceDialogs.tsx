import { useState, type ReactNode } from "react";
import { api, ApiError } from "../api/client";
import type { Facility, StatusOverride } from "../api/types";
import Dialog from "./Dialog";
import { RESOURCES, STATUSES_FOR, statusLabel, TYPE_LABEL } from "./format";

// Every dialog on the Places screen. Each one calls the server itself and shows the server's `detail` as written.
// onDone(message): the action worked; the page shows the message and reads its lists again.
// onStale(): a 404 or 409 means the lists are out of date, so the page reads them again (the dialog stays open).

interface Common {
  onDone: (message: string) => void;
  onStale: () => void;
  onClose: () => void;
}

// Runs one call: busy while waiting, the server's text on an error.
function useRun(onDone: (message: string) => void, onStale: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setError("");
    try {
      onDone(await fn());
    } catch (e) {
      // 401 and 403 are handled for the whole console ("You were signed out").
      if (e instanceof ApiError) {
        setError(e.detail);
        if (e.status === 404 || e.status === 409) onStale();
      }
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function Left({ value, max }: { value: string; max: number }) {
  const left = max - value.length;
  return <span className={left < 0 ? "chars chars-over" : "chars"}>{left} characters left</span>;
}

function Buttons({ busy, onClose, children }: { busy: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <div className="dialog-buttons">
      <button className="btn btn-outline" disabled={busy} onClick={onClose}>
        Cancel
      </button>
      {children}
    </div>
  );
}

// ------------------------------------------------------------ Reject (optional reason, max 140)

export function RejectDialog({ id, name, onDone, onStale, onClose }: Common & { id: number; name: string }) {
  const { busy, error, run } = useRun(onDone, onStale);
  const [reason, setReason] = useState("");
  const close = () => !busy && onClose();
  return (
    <Dialog title={`Reject “${name}”?`} onClose={close}>
      <p>It stays off the public map. Only Admins see it, under Rejected. You can still approve it later, or delete it for good.</p>
      <label className="field-label" htmlFor="reject-reason">
        Reason (optional, for the audit log)
      </label>
      <textarea id="reject-reason" value={reason} maxLength={140} onChange={(e) => setReason(e.target.value)} />
      <Left value={reason} max={140} />
      {error && <p className="action-error">{error}</p>}
      <Buttons busy={busy} onClose={close}>
        <button className="btn btn-danger" disabled={busy} onClick={() => run(async () => (await api.rejectPlace(id, reason.trim())).message ?? "Place rejected.")}>
          Reject
        </button>
      </Buttons>
    </Dialog>
  );
}

// ------------------------------------------------------------ Edit details (name, address, barangay, contact, note)

export interface EditValues {
  name: string;
  address: string;
  barangay: string;
  contact: string;
  note: string;
}
const EDIT_FIELDS: { key: keyof EditValues; label: string; max: number; multiline?: boolean }[] = [
  { key: "name", label: "Name", max: 100 },
  { key: "address", label: "Address", max: 200 },
  { key: "barangay", label: "Barangay", max: 80 },
  { key: "contact", label: "Contact", max: 60 },
  { key: "note", label: "Note", max: 140, multiline: true },
];

interface EditProps extends Common {
  id: number;
  initial: EditValues;
  readOnly: { label: string; value: string }[]; // type, capacity and location: shown, not editable here
  // A place on the map: GET /api/facilities has the address and barangay joined in one text, so those two fields
  // start empty and are only sent when the Admin types something (empty = keep what is saved).
  unknownAddress?: boolean;
}

export function EditDialog({ id, initial, readOnly, unknownAddress = false, onDone, onStale, onClose }: EditProps) {
  const { busy, error, run } = useRun(onDone, onStale);
  const [values, setValues] = useState<EditValues>(initial);
  const close = () => !busy && onClose();

  // Only the fields that changed are sent. An empty text clears the field (not the name).
  const changes: Partial<EditValues> = {};
  for (const f of EDIT_FIELDS) {
    const now = values[f.key].trim();
    if (unknownAddress && (f.key === "address" || f.key === "barangay") && now === "") continue;
    if (now !== initial[f.key].trim()) changes[f.key] = now;
  }
  const name = values.name.trim().replace(/\s+/g, " ");
  const nameOk = name.length >= 2 && name.length <= 100;
  const nothing = Object.keys(changes).length === 0;

  return (
    <Dialog title="Edit details" onClose={close}>
      <p>
        Only the name, address, barangay, contact and note can be changed here.{" "}
        {unknownAddress ? "An empty contact or note is cleared; an empty address or barangay keeps the saved one." : "An empty field is cleared."}
      </p>
      {EDIT_FIELDS.map((f) => (
        <div key={f.key} className="field">
          <label className="field-label" htmlFor={`edit-${f.key}`}>
            {f.label}
            {f.key === "name" ? " (required)" : ""}
          </label>
          {f.multiline ? (
            <textarea id={`edit-${f.key}`} value={values[f.key]} maxLength={f.max} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
          ) : (
            <input
              id={`edit-${f.key}`}
              value={values[f.key]}
              maxLength={f.max}
              placeholder={unknownAddress && (f.key === "address" || f.key === "barangay") ? "Leave empty to keep the saved one" : undefined}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            />
          )}
          <Left value={values[f.key]} max={f.max} />
        </div>
      ))}
      {!nameOk && <p className="field-hint">The name must be 2 to 100 characters.</p>}
      <dl className="readonly">
        {readOnly.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
      <p className="field-hint">Type, capacity and location cannot be changed here.</p>
      {error && <p className="action-error">{error}</p>}
      <Buttons busy={busy} onClose={close}>
        <button
          className="btn btn-primary"
          disabled={busy || !nameOk || nothing}
          onClick={() => run(async () => (await api.editPlace(id, changes)).message ?? "Details saved.")}
        >
          {nothing ? "Nothing changed" : "Save"}
        </button>
      </Buttons>
    </Dialog>
  );
}

// ------------------------------------------------------------ Remove (hidden for everyone, kept 30 days)

export function RemoveDialog({ id, name, onDone, onStale, onClose }: Common & { id: number; name: string }) {
  const { busy, error, run } = useRun(onDone, onStale);
  const close = () => !busy && onClose();
  return (
    <Dialog title={`Remove “${name}”?`} onClose={close}>
      <p>It disappears from the map for everyone. Its details and status history are kept for 30 days, and it can be restored from Removed until then.</p>
      {error && <p className="action-error">{error}</p>}
      <Buttons busy={busy} onClose={close}>
        <button className="btn btn-danger" disabled={busy} onClick={() => run(async () => (await api.removePlace(id)).message ?? "Evacuation center removed.")}>
          Remove
        </button>
      </Buttons>
    </Dialog>
  );
}

// ------------------------------------------------------------ Delete for good (handoff 1.5: type the name)

export function DeleteDialog({ id, name, onDone, onStale, onClose }: Common & { id: number; name: string }) {
  const { busy, error, run } = useRun(onDone, onStale);
  const [typed, setTyped] = useState("");
  const close = () => !busy && onClose();
  const same = typed.trim() === name.trim(); // the server does not check the typed name: this screen does
  return (
    <Dialog title="Delete for good?" onClose={close}>
      <p>
        {name} and all of its status history will be deleted. This cannot be undone.
      </p>
      <label className="field-label" htmlFor="delete-name">
        Type the name to confirm
      </label>
      <input id="delete-name" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
      {error && <p className="action-error">{error}</p>}
      <Buttons busy={busy} onClose={close}>
        <button className="btn btn-red" disabled={busy || !same} onClick={() => run(async () => (await api.deletePlace(id)).message)}>
          Delete for good
        </button>
      </Buttons>
    </Dialog>
  );
}

// ------------------------------------------------------------ Override the latest status

function wholeNumber(text: string, min: number, max: number): number | null | "bad" {
  if (text.trim() === "") return null;
  if (!/^\d+$/.test(text.trim())) return "bad";
  const n = Number(text.trim());
  return n >= min && n <= max ? n : "bad";
}

export function OverrideDialog({ place, onDone, onStale, onClose }: Common & { place: Facility }) {
  const { busy, error, run } = useRun(onDone, onStale);
  const evac = place.type === "evacuation_center";
  const statuses = STATUSES_FOR(place.type);
  const current = place.status;
  const [status, setStatus] = useState(current && statuses.includes(current.status) ? current.status : statuses[0]);
  const [people, setPeople] = useState(current?.people_inside != null ? String(current.people_inside) : "");
  const [capacity, setCapacity] = useState(place.max_capacity != null ? String(place.max_capacity) : "");
  const [resources, setResources] = useState<string[]>(current?.resources ?? []);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const close = () => !busy && onClose();

  const peopleN = wholeNumber(people, 0, 100000);
  const capN = wholeNumber(capacity, 1, 50000);
  const numbersOk = !evac || (peopleN !== "bad" && capN !== "bad");

  function send() {
    const body: StatusOverride = { status };
    if (evac) {
      if (typeof peopleN === "number") body.people_inside = peopleN;
      if (typeof capN === "number") body.max_capacity = capN;
      body.resources = resources;
    }
    if (note.trim()) body.note = note.trim();
    if (reason.trim()) body.reason = reason.trim();
    return run(async () => {
      const answer = await api.overrideStatus(place.id, body);
      // `message` says when the server changed what was sent (for example: people reached capacity, so saved as full).
      return answer.message ?? `Status saved as “${statusLabel(answer.status)}”.`;
    });
  }

  return (
    <Dialog title={`Fix the status of “${place.name}”`} onClose={close}>
      <p>This replaces the latest status. Nothing is erased: the old status stays in the history, and your name is recorded as “Confirmed by official”.</p>
      <label className="field-label" htmlFor="ov-status">
        Status
      </label>
      <select id="ov-status" value={status} onChange={(e) => setStatus(e.target.value)}>
        {statuses.map((s) => (
          <option key={s} value={s}>
            {statusLabel(s)}
          </option>
        ))}
      </select>
      {evac ? (
        <>
          <div className="field-pair">
            <div className="field">
              <label className="field-label" htmlFor="ov-people">
                People inside
              </label>
              <input id="ov-people" inputMode="numeric" value={people} onChange={(e) => setPeople(e.target.value)} />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="ov-cap">
                Maximum capacity
              </label>
              <input id="ov-cap" inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
            </div>
          </div>
          {!numbersOk && <p className="field-hint">People inside: a whole number from 0 to 100000. Capacity: 1 to 50000. Empty is fine.</p>}
          <span className="field-label">Resources available</span>
          <div className="check-row">
            {RESOURCES.map((r) => (
              <label key={r} className="check">
                <input
                  type="checkbox"
                  checked={resources.includes(r)}
                  onChange={(e) => setResources((list) => (e.target.checked ? [...list, r] : list.filter((x) => x !== r)))}
                />
                {r[0].toUpperCase() + r.slice(1)}
              </label>
            ))}
          </div>
        </>
      ) : (
        <p className="field-hint">A {TYPE_LABEL[place.type]?.toLowerCase() ?? "place"} only takes a status and a short note.</p>
      )}
      <label className="field-label" htmlFor="ov-note">
        Note (public, optional)
      </label>
      <textarea id="ov-note" value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} />
      <Left value={note} max={140} />
      <label className="field-label" htmlFor="ov-reason">
        Reason (audit log only, optional)
      </label>
      <input id="ov-reason" value={reason} maxLength={140} onChange={(e) => setReason(e.target.value)} />
      {error && <p className="action-error">{error}</p>}
      <Buttons busy={busy} onClose={close}>
        <button className="btn btn-primary" disabled={busy || !numbersOk} onClick={send}>
          Save status
        </button>
      </Buttons>
    </Dialog>
  );
}

// ------------------------------------------------------------ Correct the capacity (evacuation centers)

export function CapacityDialog({ place, onDone, onStale, onClose }: Common & { place: Facility }) {
  const { busy, error, run } = useRun(onDone, onStale);
  const [capacity, setCapacity] = useState(place.max_capacity != null ? String(place.max_capacity) : "");
  const [reason, setReason] = useState("");
  const close = () => !busy && onClose();
  const capN = wholeNumber(capacity, 1, 50000);
  return (
    <Dialog title={`Correct the capacity of “${place.name}”`} onClose={close}>
      <p>Users cannot change the capacity after this. Nothing is erased: the correction is added to the history with your name.</p>
      <label className="field-label" htmlFor="cap-new">
        Maximum capacity (people)
      </label>
      <input id="cap-new" inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
      {typeof capN !== "number" && <p className="field-hint">A whole number from 1 to 50000.</p>}
      <label className="field-label" htmlFor="cap-reason">
        Reason (audit log only, optional)
      </label>
      <input id="cap-reason" value={reason} maxLength={140} onChange={(e) => setReason(e.target.value)} />
      {error && <p className="action-error">{error}</p>}
      <Buttons busy={busy} onClose={close}>
        <button
          className="btn btn-primary"
          disabled={busy || typeof capN !== "number"}
          onClick={() =>
            typeof capN === "number" &&
            run(async () => {
              const answer = await api.correctCapacity(place.id, capN, reason.trim());
              return `Capacity saved: ${answer.max_capacity ?? capN} people.`;
            })
          }
        >
          Save capacity
        </button>
      </Buttons>
    </Dialog>
  );
}
