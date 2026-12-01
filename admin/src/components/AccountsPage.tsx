import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Account } from "../api/types";
import { useAuth } from "../auth";
import { dateTime } from "./format";
import BlockedPhonesPanel from "./BlockedPhonesPanel";
import { CreateAccountDialog, LockAccountDialog, PasswordShownDialog, RemoveAccountDialog, ResetPasswordDialog } from "./AccountDialogs";
import AuditLogPanel from "./AuditLogPanel";

type Tab = "admins" | "blocked" | "audit";
type Open =
  | { kind: "create" }
  | { kind: "lock"; account: Account }
  | { kind: "reset"; account: Account }
  | { kind: "remove"; account: Account }
  | { kind: "shown"; name: string; password: string; created: boolean }
  | null;

const errorText = (e: unknown) => (e instanceof ApiError ? e.detail : "Can't connect. SILONG needs the internet. Check your connection and try again.");

export default function AccountsPage() {
  const [tab, setTab] = useState<Tab>("admins");
  return (
    <div className="content-page">
      <header className="content-heading">
        <div>
          <h1>Accounts</h1>
          <p>Admin accounts and phones blocked after false reports.</p>
        </div>
      </header>
      <nav className="content-sections" aria-label="Accounts sections">
        {([["admins", "Admins"], ["blocked", "Blocked phones"], ["audit", "Audit log"]] as [Tab, string][]).map(([id, label]) => (
          <button key={id} className={`pill ${tab === id ? "pill-on" : ""}`} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>
      {tab === "admins" ? <AdminsPanel /> : tab === "blocked" ? <BlockedPhonesPanel /> : <AuditLogPanel />}
    </div>
  );
}

function AdminsPanel() {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setAccounts(await api.getAccounts());
    } catch (e) {
      setError(errorText(e)); // the last list stays on screen
    } finally {
      setLoading(false);
    }
  }, []);
  // Defer the request one task so the effect synchronizes with the API without a cascading render.
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const reload = () => { setLoading(true); void load(); };
  const close = () => { if (!busy) { setOpen(null); setFormError(""); } };

  // Runs one action. The server's text is shown as written; after a 404 or 409 the list is read again.
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      await action();
      await load();
    } catch (e) {
      setFormError(errorText(e));
      if (e instanceof ApiError && (e.status === 404 || e.status === 409)) await load();
    } finally {
      setBusy(false);
    }
  };

  const create = (name: string, password: string) =>
    run(async () => {
      await api.createAccount(name, password);
      setOpen({ kind: "shown", name, password, created: true });
    });
  const reset = (account: Account, password: string) =>
    run(async () => {
      await api.resetAccountPassword(account.id, password);
      setOpen({ kind: "shown", name: account.name, password, created: false });
    });
  const lock = (account: Account) =>
    run(async () => {
      await api.lockAccount(account.id);
      setOpen(null);
      setNotice(`${account.name} is locked and signed out. Unlock brings the account back.`);
    });
  const remove = (account: Account) =>
    run(async () => {
      const done = await api.removeAccount(account.id);
      setOpen(null);
      setNotice(done.message);
    });
  const unlock = async (account: Account) => {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await api.unlockAccount(account.id);
      setNotice(`${account.name} is unlocked and can sign in again.`);
      await load();
    } catch (e) {
      setError(errorText(e));
      if (e instanceof ApiError && (e.status === 404 || e.status === 409)) await load();
    } finally {
      setBusy(false);
    }
  };

  const activeCount = accounts?.filter((a) => a.status === "active").length ?? 0;

  return (
    <>
      {notice && <p className="notice-ok content-message" role="status">{notice}</p>}
      {error && (
        <p className="notice-error content-message" role="alert">
          {error} <button className="link-btn" onClick={reload}>Try again</button>
        </p>
      )}
      <section className="panel content-panel">
        <div className="panel-head">
          <div>
            <h2>Admins</h2>
            <p>Everyone here is an Admin and can do everything. A password is shown once, when you create or reset it.</p>
          </div>
          <div className="row-actions">
            <button className="btn btn-outline" onClick={reload} disabled={loading}>Refresh</button>
            <button className="btn btn-primary" onClick={() => { setFormError(""); setOpen({ kind: "create" }); }}>New Admin</button>
          </div>
        </div>
        {loading && !accounts ? (
          <p className="empty">Loading…</p>
        ) : !accounts ? null : accounts.length === 0 ? (
          <p className="empty">No accounts yet. Create the first Admin from the backend folder: py scripts/create_admin.py.</p>
        ) : (
          <table className="ptable accounts-table">
            <colgroup><col style={{ width: "22%" }} /><col style={{ width: "19%" }} /><col style={{ width: "17%" }} /><col style={{ width: "17%" }} /><col style={{ width: "25%" }} /></colgroup>
            <thead>
              <tr><th>Name</th><th>Status</th><th>Created</th><th>Last sign-in</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {accounts.map((a) => {
                const mine = a.id === user?.id;
                const locked = a.status !== "active";
                const lastActive = a.status === "active" && activeCount <= 1;
                const why = (verb: string) => (mine ? `You cannot ${verb} your own account.` : lastActive ? `You cannot ${verb} the last active Admin.` : undefined);
                return (
                  <tr key={a.id} className="ptable-row">
                    <td><span className="cell-name">{a.name}</span>{mine && <span className="cell-sub">You</span>}</td>
                    <td>
                      {a.status === "active" && <span className="chip chip-green">Active</span>}
                      {a.status === "locked_by_admin" && <span className="chip chip-red">Locked by an Admin</span>}
                      {a.status === "locked_for_wrong_tries" && <span className="chip chip-yellow">Locked: wrong tries</span>}
                      {a.status === "locked_for_wrong_tries" && a.locked_until && <span className="cell-sub">until {dateTime(a.locked_until)}</span>}
                    </td>
                    <td>{dateTime(a.created_at)}{a.created_by && <span className="cell-sub">by {a.created_by}</span>}</td>
                    <td>{a.last_sign_in_at ? dateTime(a.last_sign_in_at) : "Never"}</td>
                    <td>
                      <div className="row-actions">
                        {locked ? (
                          <button className="btn btn-sm btn-green" disabled={busy} onClick={() => void unlock(a)}>Unlock</button>
                        ) : (
                          <button className="btn btn-sm btn-outline" disabled={busy || mine || lastActive} title={why("lock")} onClick={() => { setFormError(""); setOpen({ kind: "lock", account: a }); }}>Lock</button>
                        )}
                        <button className="btn btn-sm btn-outline" disabled={busy || mine} title={why("reset the password of")} onClick={() => { setFormError(""); setOpen({ kind: "reset", account: a }); }}>Reset password</button>
                        <button className="btn btn-sm btn-danger" disabled={busy || mine || lastActive} title={why("remove")} onClick={() => { setFormError(""); setOpen({ kind: "remove", account: a }); }}>Remove</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      {open?.kind === "create" && <CreateAccountDialog busy={busy} error={formError} onClose={close} onSubmit={(n, p) => void create(n, p)} />}
      {open?.kind === "reset" && <ResetPasswordDialog account={open.account} busy={busy} error={formError} onClose={close} onSubmit={(p) => void reset(open.account, p)} />}
      {open?.kind === "lock" && <LockAccountDialog account={open.account} busy={busy} error={formError} onClose={close} onConfirm={() => void lock(open.account)} />}
      {open?.kind === "remove" && <RemoveAccountDialog account={open.account} busy={busy} error={formError} onClose={close} onConfirm={() => void remove(open.account)} />}
      {open?.kind === "shown" && <PasswordShownDialog name={open.name} password={open.password} created={open.created} onDone={() => setOpen(null)} />}
    </>
  );
}
