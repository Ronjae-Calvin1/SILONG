import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { Advisory, AdvisoryKind, AdvisorySource, ContactSettings, EmergencyCategory, EmergencyNumber } from "../api/types";
import Dialog from "./Dialog";

// "advisories" is the Warnings section (its old name is kept so nothing else changes).
type Section = "advisories" | "updates" | "sources" | "numbers" | "contact";
type FormState = { kind: "advisory"; postKind: AdvisoryKind; item?: Advisory } | { kind: "source"; item?: AdvisorySource } | { kind: "number"; item?: EmergencyNumber } | { kind: "delete"; target: "advisory" | "source" | "number"; id: number; label: string } | null;
const CATEGORIES: { value: EmergencyCategory; label: string }[] = [
  { value: "medical", label: "Medical" }, { value: "accident", label: "Accident" }, { value: "flood", label: "Flood" },
  { value: "violence", label: "Violence" }, { value: "missing_person", label: "Missing person" },
];

export default function ContentPage() {
  const [section, setSection] = useState<Section>("advisories");
  const [advisories, setAdvisories] = useState<Advisory[]>([]);
  const [sources, setSources] = useState<AdvisorySource[]>([]);
  const [numbers, setNumbers] = useState<EmergencyNumber[]>([]);
  const [settings, setSettings] = useState<ContactSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState<FormState>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [settingsDraft, setSettingsDraft] = useState<ContactSettings>({ control_room_number: null, support_email: null, support_number: null });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      if (section === "advisories" || section === "updates") setAdvisories(await api.getAdvisories());
      else if (section === "sources") setSources(await api.getAdvisorySources());
      else if (section === "numbers") setNumbers(await api.getEmergencyNumbers());
      else { const value = await api.getContactSettings(); setSettings(value); setSettingsDraft(value); }
    } catch (e) { setError(e instanceof ApiError ? e.detail : "Can't connect. SILONG needs the internet. Check your connection and try again."); }
    finally { setLoading(false); }
  }, [section]);
  // Defer the request one task so the effect synchronizes with the API without a cascading render.
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true); setFormError(""); setError("");
    try { await action(); setForm(null); setNotice(success); setLoading(true); await load(); }
    catch (e) { setFormError(e instanceof ApiError ? e.detail : "Can't connect. SILONG needs the internet. Check your connection and try again."); if (e instanceof ApiError && (e.status === 404 || e.status === 409)) await load(); }
    finally { setBusy(false); }
  };
  const doDelete = async () => {
    if (form?.kind !== "delete") return;
    const f = form;
    await run(async () => { if (f.target === "advisory") await api.deleteAdvisory(f.id); else if (f.target === "source") await api.deleteAdvisorySource(f.id); else await api.deleteEmergencyNumber(f.id); }, "Removed.");
  };
  const moveNumber = async (index: number, delta: number) => {
    const next = [...numbers]; [next[index], next[index + delta]] = [next[index + delta], next[index]];
    setError(""); setNotice("");
    try { setNumbers(await api.orderEmergencyNumbers(next.map((n) => n.id))); setNotice("Emergency number order saved."); }
    catch (e) { setError(e instanceof ApiError ? e.detail : "Can't connect. SILONG needs the internet. Check your connection and try again."); await load(); }
  };
  const saveSettings = async () => {
    if (!settings) return;
    const changes: Partial<ContactSettings> = {};
    for (const key of ["control_room_number", "support_email", "support_number"] as const) {
      const value = settingsDraft[key]?.trim() || null;
      if (value !== settings[key]) changes[key] = value;
    }
    if (!Object.keys(changes).length) return;
    setSavingSettings(true); setSettingsError(""); setNotice("");
    try { const updated = await api.patchContactSettings(changes); setSettings(updated); setSettingsDraft(updated); setNotice("Contact settings saved."); }
    catch (e) { setSettingsError(e instanceof ApiError ? e.detail : "Can't connect. SILONG needs the internet. Check your connection and try again."); }
    finally { setSavingSettings(false); }
  };
  const changedSettings = settings ? (["control_room_number", "support_email", "support_number"] as const).some((key) => (settingsDraft[key]?.trim() || null) !== settings[key]) : false;

  return <div className="content-page">
    <header className="content-heading"><div><h1>Content</h1><p>Use this page to enter the real Batangas City CDRRMO numbers and advisories without touching code.</p></div><button className="btn btn-outline btn-refresh" aria-label="Refresh" onClick={() => { setLoading(true); void load(); }} disabled={loading}><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg><span className="btn-refresh-label">Refresh</span></button></header>
    <nav className="content-sections" aria-label="Content sections">{([["advisories", "Warnings"], ["updates", "Updates"], ["sources", "Official sources"], ["numbers", "Emergency numbers"], ["contact", "Contact settings"]] as [Section, string][]).map(([id, label]) => <button key={id} className={`pill ${section === id ? "pill-on" : ""}`} aria-pressed={section === id} onClick={() => { setLoading(true); setSection(id); setNotice(""); }}>{label}</button>)}</nav>
    {notice && <p className="notice-ok content-message" role="status">{notice}</p>}
    {error && <p className="notice-error content-message" role="alert">{error} <button className="link-btn" onClick={() => { setLoading(true); void load(); }}>Try again</button></p>}
    {loading && <p className="empty content-message">Loading…</p>}
    {!loading && !error && (section === "advisories" || section === "updates") && (() => {
      // Warnings and Updates are one list on the server, told apart by `kind` (an older server sends none: a warning).
      const postKind: AdvisoryKind = section === "advisories" ? "warning" : "update";
      const isWarning = postKind === "warning";
      const list = advisories.filter((a) => (a.kind ?? "warning") === postKind);
      const act = async (action: () => Promise<unknown>, success: string) => { setBusy(true); setError(""); setNotice(""); try { await action(); setNotice(success); await load(); } catch (e) { setError(e instanceof ApiError ? e.detail : "Can't connect. SILONG needs the internet. Check your connection and try again."); } finally { setBusy(false); } };
      return <section className="panel content-panel"><div className="panel-head"><div><h2>{isWarning ? "Warnings" : "Updates"}</h2><p>{isWarning ? "Official advisories. They show in the public Warnings tab only when the organization is on the Official sources list. Pinned ones come first." : "Local news and social media posts, from any source. Every update needs a link to the original post. Pinned ones come first."}</p></div><button className="btn btn-primary" onClick={() => { setForm({ kind: "advisory", postKind }); setFormError(""); }}>{isWarning ? "Add warning" : "Add update"}</button></div>
      {list.length === 0 ? <p className="empty">{isWarning ? "No warnings yet. Add one when PAGASA, NDRRMC or the city issues a notice." : "No updates yet. Add local news or a social media post, with its link."}</p> : <div className="content-list">{list.map((a) => <article className="content-item" key={a.id}><div className="content-item-head"><h3>{a.title}</h3>{isWarning ? <span className={a.is_official ? "chip chip-green" : "chip chip-yellow"}>{a.is_official ? "Official" : "Not official: hidden from Warnings"}</span> : a.is_official && <span className="chip chip-grey">Official source</span>}</div><p className="content-meta">{a.organization}{a.pinned ? " · Pinned" : ""}</p><p className="content-body">{a.details}</p><a href={a.source_url} target="_blank" rel="noreferrer">{isWarning ? "Read original source" : "Open the original post"}</a><div className="content-actions"><button className="btn btn-sm btn-outline" disabled={busy} onClick={() => void act(() => api.pinAdvisory(a.id, !a.pinned), a.pinned ? "Unpinned." : "Pinned.")}>{a.pinned ? "Unpin" : "Pin"}</button><button className="btn btn-sm btn-outline" onClick={() => { setForm({ kind: "advisory", postKind, item: a }); setFormError(""); }}>Edit</button><button className="btn btn-sm btn-outline" disabled={busy} onClick={() => void act(() => api.editAdvisory(a.id, { kind: isWarning ? "update" : "warning" }), isWarning ? "Moved to Updates." : "Moved to Warnings.")}>{isWarning ? "Move to Updates" : "Move to Warnings"}</button><button className="btn btn-sm btn-danger" onClick={() => setForm({ kind: "delete", target: "advisory", id: a.id, label: a.title })}>Delete</button></div></article>)}</div>}</section>;
    })()}
    {!loading && !error && section === "sources" && <section className="panel content-panel"><div className="panel-head"><div><h2>Official sources</h2><p>Matching an organization to this list marks its advisory as Official.</p></div><button className="btn btn-primary" onClick={() => { setForm({ kind: "source" }); setFormError(""); }}>Add source</button></div>
      {sources.length === 0 ? <p className="empty">No official sources are listed.</p> : <ul className="content-source-list">{sources.map((s) => <li key={s.id}><strong>{s.name}</strong><span className="content-actions"><button className="btn btn-sm btn-outline" onClick={() => { setForm({ kind: "source", item: s }); setFormError(""); }}>Rename</button><button className="btn btn-sm btn-danger" onClick={() => setForm({ kind: "delete", target: "source", id: s.id, label: s.name })}>Remove</button></span></li>)}</ul>}</section>}
    {!loading && !error && section === "numbers" && <section className="panel content-panel"><div className="panel-head"><div><h2>Emergency numbers</h2><p>Removing 911 from this list does not remove the fixed 911 shown on the public site.</p></div><button className="btn btn-primary" onClick={() => { setForm({ kind: "number" }); setFormError(""); }}>Add number</button></div>
      {numbers.length === 0 ? <p className="empty">No emergency numbers in this list. The public site still shows its fixed 911.</p> : <ol className="content-number-list">{numbers.map((n, i) => <li className="content-item" key={n.id}><div className="content-item-head"><h3>{n.name} <span className="content-number">{n.number}</span></h3><span className="content-meta">{n.category ? CATEGORIES.find((c) => c.value === n.category)?.label : "General"}</span></div>{n.description && <p>{n.description}</p>}<div className="content-actions"><button className="btn btn-sm btn-outline" aria-label={`Move ${n.name} up`} disabled={busy || i === 0} onClick={() => void moveNumber(i, -1)}>Move up</button><button className="btn btn-sm btn-outline" aria-label={`Move ${n.name} down`} disabled={busy || i === numbers.length - 1} onClick={() => void moveNumber(i, 1)}>Move down</button><button className="btn btn-sm btn-outline" onClick={() => { setForm({ kind: "number", item: n }); setFormError(""); }}>Edit</button><button className="btn btn-sm btn-danger" onClick={() => setForm({ kind: "delete", target: "number", id: n.id, label: n.name })}>Remove</button></div></li>)}</ol>}</section>}
    {!loading && !error && section === "contact" && <section className="panel content-panel"><div className="panel-head"><div><h2>Contact settings</h2><p>Control-room number: phone console “Call the control room” button. Support email and number: user site's Contact support page.</p></div></div>{settings && <div className="settings-form">
      <label className="field"><span className="field-label">Control-room number</span><input value={settingsDraft.control_room_number ?? ""} maxLength={30} onChange={(e) => setSettingsDraft({ ...settingsDraft, control_room_number: e.target.value })} /><small>Only shown in this form and the Admin phone console. It is never public.</small><CharCount value={settingsDraft.control_room_number ?? ""} max={30} /></label>
      <label className="field"><span className="field-label">Support email</span><input type="email" value={settingsDraft.support_email ?? ""} maxLength={120} onChange={(e) => setSettingsDraft({ ...settingsDraft, support_email: e.target.value })} /><CharCount value={settingsDraft.support_email ?? ""} max={120} /></label>
      <label className="field"><span className="field-label">Support number</span><input value={settingsDraft.support_number ?? ""} maxLength={30} onChange={(e) => setSettingsDraft({ ...settingsDraft, support_number: e.target.value })} /><CharCount value={settingsDraft.support_number ?? ""} max={30} /></label>
      {settingsError && <p className="notice-error" role="alert">{settingsError}</p>}<button className="btn btn-primary" disabled={!changedSettings || savingSettings} onClick={() => void saveSettings()}>{savingSettings ? "Saving…" : "Save settings"}</button>
    </div>}</section>}
    {form && <ContentDialog form={form} busy={busy} error={formError} close={() => !busy && setForm(null)} submit={run} deleteIt={doDelete} />}
  </div>;
}

// "https://www.facebook.com/brgy.malanday/posts/1" -> "facebook.com"; "" when the link is not a web address yet.
function siteName(link: string) { try { return new URL(link.trim()).hostname.replace(/^www\./, ""); } catch { return ""; } }
function CharCount({ value, max }: { value: string; max: number }) { return <span className={max - value.length < 0 ? "chars chars-over" : "chars"}>{max - value.length} characters left</span>; }
function ContentDialog({ form, busy, error, close, submit, deleteIt }: { form: Exclude<FormState, null>; busy: boolean; error: string; close: () => void; submit: (action: () => Promise<unknown>, success: string) => Promise<void>; deleteIt: () => Promise<void> }) {
  const [title, setTitle] = useState(form.kind === "advisory" ? form.item?.title ?? "" : "");
  const [details, setDetails] = useState(form.kind === "advisory" ? form.item?.details ?? "" : "");
  const [organization, setOrganization] = useState(form.kind === "advisory" ? form.item?.organization ?? "" : "");
  const [url, setUrl] = useState(form.kind === "advisory" ? form.item?.source_url ?? "" : "");
  const [name, setName] = useState(form.kind === "source" ? form.item?.name ?? "" : form.kind === "number" ? form.item?.name ?? "" : "");
  const [number, setNumber] = useState(form.kind === "number" ? form.item?.number ?? "" : "");
  const [description, setDescription] = useState(form.kind === "number" ? form.item?.description ?? "" : "");
  const [category, setCategory] = useState<EmergencyCategory | "">(form.kind === "number" ? form.item?.category ?? "" : "");
  if (form.kind === "delete") return <Dialog title={form.target === "source" ? `Remove “${form.label}”?` : form.target === "number" ? `Remove “${form.label}”?` : "Delete this post?"} onClose={close}><p>{form.target === "source" ? "Its advisories stay, but stop showing as Official until a matching source is added again." : form.target === "number" ? "You can add this number again later. The public site always keeps its fixed 911." : "It will be removed from the public site. Add it again if it is needed later."}</p>{error && <p className="action-error">{error}</p>}<div className="dialog-buttons"><button className="btn btn-outline" disabled={busy} onClick={close}>Cancel</button><button className="btn btn-danger" disabled={busy} onClick={() => void deleteIt()}>{busy ? "Removing…" : "Confirm"}</button></div></Dialog>;
  const edit = Boolean(form.item);
  const save = () => {
    if (form.kind === "advisory") {
      // An update may leave Source empty: then the link's website stands in (e.g. "facebook.com"). A warning always needs it.
      const source = organization.trim() || (form.postKind === "update" ? siteName(url) : "");
      const all = { title: title.trim(), details: details.trim(), organization: source, source_url: url.trim() };
      if (edit) { const before = form.item!; const changes: Partial<typeof all> = {}; for (const key of Object.keys(all) as (keyof typeof all)[]) if (all[key] !== before[key]) changes[key] = all[key]; if (!Object.keys(changes).length) return; return void submit(() => api.editAdvisory(before.id, changes), "Saved."); }
      return void submit(() => api.createAdvisory({ ...all, kind: form.postKind }), form.postKind === "update" ? "Update added." : "Warning added.");
    }
    if (form.kind === "source") return void submit(() => edit ? api.editAdvisorySource(form.item!.id, name.trim()) : api.addAdvisorySource(name.trim()), edit ? "Source renamed." : "Source added.");
    const full = { number: number.trim(), name: name.trim(), description: description.trim() || null, category: category || null };
    if (edit) { const before = form.item!; const changes: Partial<typeof full> = {}; for (const key of Object.keys(full) as (keyof typeof full)[]) if (full[key] !== before[key]) changes[key] = full[key] as never; if (!Object.keys(changes).length) return; return void submit(() => api.editEmergencyNumber(before.id, changes), "Emergency number saved."); }
    return void submit(() => api.addEmergencyNumber(full), "Emergency number added.");
  };
  return <Dialog title={form.kind === "advisory" ? `${edit ? "Edit" : "Add"} ${form.postKind === "update" ? "update" : "warning"}` : form.kind === "source" ? `${edit ? "Rename" : "Add"} official source` : `${edit ? "Edit" : "Add"} emergency number`} onClose={close}>
    {form.kind === "advisory" && form.postKind === "warning" && <><Field label="Title" value={title} max={120} onChange={setTitle}/><Field label="Details" value={details} max={1000} onChange={setDetails} area/><Field label="Organization (must be on the Official sources list)" value={organization} max={80} onChange={setOrganization}/><Field label="Source URL (http or https)" value={url} max={500} onChange={setUrl} type="url"/></>}
    {form.kind === "advisory" && form.postKind === "update" && <><Field label="Title" value={title} max={120} onChange={setTitle}/><Field label="Summary" value={details} max={1000} onChange={setDetails} area/><Field label="Source (optional: page or group name; empty = the link's website)" value={organization} max={80} onChange={setOrganization}/><Field label="Link to the original post (http or https)" value={url} max={500} onChange={setUrl} type="url"/></>}
    {form.kind === "source" && <Field label="Name" value={name} max={80} onChange={setName}/>}
    {form.kind === "number" && <><Field label="Number" value={number} max={30} onChange={setNumber}/><Field label="Name" value={name} max={80} onChange={setName}/><Field label="Description (optional)" value={description} max={140} onChange={setDescription}/><label className="field"><span className="field-label">Category (optional)</span><select value={category} onChange={(e) => setCategory(e.target.value as EmergencyCategory | "")}><option value="">General number</option>{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label></>}
    {error && <p className="action-error" role="alert">{error}</p>}<div className="dialog-buttons"><button className="btn btn-outline" disabled={busy} onClick={close}>Cancel</button><button className="btn btn-primary" disabled={busy || !formChanged(form, { title, details, organization, url, name, number, description, category })} onClick={save}>{busy ? "Saving…" : "Save"}</button></div>
  </Dialog>;
}
function formChanged(form: Exclude<FormState, null>, v: { title: string; details: string; organization: string; url: string; name: string; number: string; description: string; category: EmergencyCategory | "" }) {
  if (form.kind === "delete") return true;
  if (form.kind === "advisory") {
    if (!form.item) return [v.title, v.details, v.organization, v.url].some((x) => x.trim() !== "");
    const original = form.item;
    return [v.title, v.details, v.organization, v.url].some((x, i) => x.trim() !== [original.title, original.details, original.organization, original.source_url][i]);
  }
  if (form.kind === "source") return form.item ? v.name.trim() !== form.item.name : v.name.trim() !== "";
  return form.item ? v.number.trim() !== form.item.number || v.name.trim() !== form.item.name || (v.description.trim() || null) !== form.item.description || (v.category || null) !== form.item.category : [v.number, v.name, v.description, v.category].some((x) => x.trim() !== "");
}
function Field({ label, value, max, onChange, area = false, type = "text" }: { label: string; value: string; max: number; onChange: (v: string) => void; area?: boolean; type?: string }) { return <label className="field"><span className="field-label">{label}</span>{area ? <textarea value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} /> : <input type={type} value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} />}<CharCount value={value} max={max}/></label>; }
