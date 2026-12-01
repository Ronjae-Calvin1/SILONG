import { useEffect, useRef, useState } from "react";
import ChangePasswordDialog from "./ChangePasswordDialog";
import { ActivityPanel } from "./ActivityPanel";

// The Admin's name with a small arrow in the top bar. A long name is cut short; the arrow always stays visible.
export default function UserMenu({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="user-menu" ref={box}>
      <button className="user-menu-btn" aria-haspopup="menu" aria-expanded={open} title={name} onClick={() => setOpen((o) => !o)}>
        <span className="user-menu-name">{name}</span>
        <span className="user-menu-arrow" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="user-menu-list" role="menu">
          <button role="menuitem" onClick={() => { setOpen(false); setDialog(true); }}>Change password</button>
          <div className="user-menu-activity"><ActivityPanel signinNote /></div>
        </div>
      )}
      {dialog && <ChangePasswordDialog onClose={() => setDialog(false)} />}
    </div>
  );
}
