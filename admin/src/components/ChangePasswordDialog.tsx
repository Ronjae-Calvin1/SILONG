import { useEffect, useId, useState } from "react";
import { api, ApiError, waitSeconds } from "../api/client";
import Dialog from "./Dialog";

const PASSWORD_MAX = 200;

// Handoff 2.9 and 5.1. A wrong current password is a 403 that is counted and does NOT sign you out (keepSession in the client).
export default function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [waitLeft, setWaitLeft] = useState(0); // seconds, after a 429
  const ids = [useId(), useId(), useId()];

  useEffect(() => {
    if (waitLeft <= 0) return;
    const t = window.setTimeout(() => setWaitLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [waitLeft]);

  const submit = async () => {
    if (busy || waitLeft > 0) return;
    if (next !== again) {
      setError("The two new passwords are not the same.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const answer = await api.changePassword(current, next);
      setCurrent("");
      setNext("");
      setAgain("");
      setDone(answer.message);
    } catch (e) {
      if (!(e instanceof ApiError)) {
        setError("Can't connect. SILONG needs the internet. Check your connection and try again.");
      } else {
        setError(e.detail); // 403 wrong current password, 422 short or same password, 429: the server's text as written
        if (e.status === 403) setCurrent("");
        if (e.status === 429) setWaitLeft(waitSeconds(e.detail) ?? 60);
        if (e.status === 401) void api.me().catch(() => undefined); // the sign-in is gone: this call shows "You were signed out"
      }
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Dialog title="Password changed" onClose={onClose}>
        <p className="notice-ok" role="status">{done}</p>
        <p>Your other sign-ins have ended. You stay signed in on this one.</p>
        <div className="dialog-buttons"><button className="btn btn-primary" onClick={onClose}>Done</button></div>
      </Dialog>
    );
  }

  const label = waitLeft > 0 ? `Wait ${Math.ceil(waitLeft / 60)} min` : busy ? "Saving…" : "Change password";
  return (
    <Dialog title="Change password" onClose={() => !busy && onClose()}>
      <div className="field">
        <label className="field-label" htmlFor={ids[0]}>Current password</label>
        <input id={ids[0]} type="password" value={current} maxLength={PASSWORD_MAX} autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor={ids[1]}>New password</label>
        <input id={ids[1]} type="password" value={next} maxLength={PASSWORD_MAX} autoComplete="new-password" onChange={(e) => setNext(e.target.value)} />
        <small className="field-note">At least 8 characters, different from the current one.</small>
      </div>
      <div className="field">
        <label className="field-label" htmlFor={ids[2]}>Confirm new password</label>
        <input id={ids[2]} type="password" value={again} maxLength={PASSWORD_MAX} autoComplete="new-password" onChange={(e) => setAgain(e.target.value)} />
      </div>
      {error && <p className="action-error" role="alert">{error}</p>}
      <div className="dialog-buttons">
        <button className="btn btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy || waitLeft > 0 || !current || !next || !again} onClick={() => void submit()}>{label}</button>
      </div>
    </Dialog>
  );
}
