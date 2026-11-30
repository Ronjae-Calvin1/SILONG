import { useId, useRef, useState } from "react";
import type { Account } from "../api/types";
import Dialog from "./Dialog";
import { makePassword } from "./password";

const NAME_MAX = 50; // backend/app/accounts.py: NAME_MIN, NAME_MAX = 2, 50
const PASSWORD_MAX = 200; // accounts.PASSWORD_MAX; the minimum (8) is checked by the server

function CharCount({ value, max }: { value: string; max: number }) {
  return <span className={max - value.length < 0 ? "chars chars-over" : "chars"}>{max - value.length} characters left</span>;
}

// A password the Admin types, or makes with "Make one". Shown as dots until "Show" (or after "Make one", so it can be read out).
function PasswordField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint: string }) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      <div className="pw-row">
        <input id={id} type={show ? "text" : "password"} value={value} maxLength={PASSWORD_MAX} autoComplete="new-password" onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="btn btn-sm btn-outline" aria-pressed={show} onClick={() => setShow((s) => !s)}>{show ? "Hide" : "Show"}</button>
        <button type="button" className="btn btn-sm btn-outline" onClick={() => { onChange(makePassword()); setShow(true); }}>Make one</button>
      </div>
      <small className="field-note">{hint}</small>
      <CharCount value={value} max={PASSWORD_MAX} />
    </div>
  );
}

interface FormProps {
  busy: boolean;
  error: string;
  onClose: () => void;
}

export function CreateAccountDialog({ busy, error, onClose, onSubmit }: FormProps & { onSubmit: (name: string, password: string) => void }) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const nameId = useId();
  return (
    <Dialog title="New Admin account" onClose={() => !busy && onClose()}>
      <p>Every account is an Admin. You choose the first password and tell the person yourself.</p>
      <div className="field">
        <label className="field-label" htmlFor={nameId}>Name</label>
        <input id={nameId} value={name} maxLength={NAME_MAX} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        <small className="field-note">2 to 50 characters. Not the same as another account.</small>
        <CharCount value={name} max={NAME_MAX} />
      </div>
      <PasswordField label="Password" value={password} onChange={setPassword} hint="At least 8 characters. Type one, or press Make one." />
      {error && <p className="action-error" role="alert">{error}</p>}
      <div className="dialog-buttons">
        <button className="btn btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy || !name.trim() || !password} onClick={() => onSubmit(name.trim(), password)}>{busy ? "Creating…" : "Create account"}</button>
      </div>
    </Dialog>
  );
}

export function ResetPasswordDialog({ account, busy, error, onClose, onSubmit }: FormProps & { account: Account; onSubmit: (password: string) => void }) {
  const [password, setPassword] = useState("");
  return (
    <Dialog title={`Reset password for ${account.name}?`} onClose={() => !busy && onClose()}>
      <p>{account.name} is signed out everywhere and their wrong-try lock is cleared. You must tell them the new password yourself.</p>
      <PasswordField label="New password" value={password} onChange={setPassword} hint="At least 8 characters. Type one, or press Make one." />
      {error && <p className="action-error" role="alert">{error}</p>}
      <div className="dialog-buttons">
        <button className="btn btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy || !password} onClick={() => onSubmit(password)}>{busy ? "Saving…" : "Reset password"}</button>
      </div>
    </Dialog>
  );
}

export function LockAccountDialog({ account, busy, error, onClose, onConfirm }: FormProps & { account: Account; onConfirm: () => void }) {
  return (
    <Dialog title={`Lock ${account.name}?`} onClose={() => !busy && onClose()}>
      <p>{account.name} is signed out at once and cannot sign in until an Admin unlocks the account. This can be undone with Unlock.</p>
      {error && <p className="action-error" role="alert">{error}</p>}
      <div className="dialog-buttons">
        <button className="btn btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn btn-red" disabled={busy} onClick={onConfirm}>{busy ? "Locking…" : "Lock account"}</button>
      </div>
    </Dialog>
  );
}

// Same pattern as "Delete for good" (handoff 1.5): the red button waits until the name is typed. The server does not check it.
export function RemoveAccountDialog({ account, busy, error, onClose, onConfirm }: FormProps & { account: Account; onConfirm: () => void }) {
  const [typed, setTyped] = useState("");
  const id = useId();
  return (
    <Dialog title="Remove this account?" onClose={() => !busy && onClose()}>
      <p>The account of {account.name} will be removed and they are signed out. This cannot be undone: to give them access again, create a new account. What they did stays in the audit log.</p>
      <div className="field">
        <label className="field-label" htmlFor={id}>Type the name to confirm</label>
        <input id={id} value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
      </div>
      {error && <p className="action-error" role="alert">{error}</p>}
      <div className="dialog-buttons">
        <button className="btn btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn btn-red" disabled={busy || typed.trim() !== account.name} onClick={onConfirm}>{busy ? "Removing…" : "Remove account"}</button>
      </div>
    </Dialog>
  );
}

// The password is shown ONCE. Only the Done button closes this dialog (not Escape, not a click outside), so it cannot vanish by accident.
export function PasswordShownDialog({ name, password, created, onDone }: { name: string; password: string; created: boolean; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [copyNote, setCopyNote] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopyNote("Copied.");
    } catch {
      input.current?.select();
      setCopyNote("Could not copy. The password is selected: press Ctrl+C.");
    }
  };
  return (
    <Dialog title={created ? `Account created for ${name}` : `Password reset for ${name}`} onClose={() => undefined}>
      <p>{created ? `Give ${name} this password. They sign in with their name and this password.` : `${name} was signed out everywhere. Give them this new password.`}</p>
      <div className="pw-row">
        <input ref={input} className="pw-shown" readOnly value={password} aria-label={`Password for ${name}`} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn btn-primary btn-sm" onClick={() => void copy()}>Copy</button>
      </div>
      {copyNote && <p className="notice-ok pw-note" role="status">{copyNote}</p>}
      <p className="action-error">This password will not be shown again. Copy it now.</p>
      <div className="dialog-buttons">
        <button className="btn btn-primary" onClick={onDone}>Done</button>
      </div>
    </Dialog>
  );
}
