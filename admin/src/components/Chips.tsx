import type { AdminReport } from "../api/types";
import MiniIcon, { type MiniIconName } from "./MiniIcon";

// Chip for the status, or for the hazard state. `phone` shows "Mine" for a report you took.
export default function Chips({ r, phone = false }: { r: AdminReport; phone?: boolean }) {
  const chips: { text: string; tone: string; icon: MiniIconName }[] = [];
  if (r.status === "resolved") chips.push({ text: "Resolved", tone: "green", icon: "check" });
  else if (r.status === "false") chips.push({ text: "False", tone: "grey", icon: "x" });
  else if (r.status === "cancelled") chips.push({ text: "Cancelled by sender", tone: "grey", icon: "x" });
  else {
    if (r.kind === "hazard") {
      if (r.hazard_state === "verified") chips.push({ text: "Verified", tone: "green", icon: "shield" });
      else if (r.hazard_state === "unconfirmed") chips.push({ text: "Unconfirmed", tone: "yellow", icon: "question" });
      else chips.push({ text: "Pending", tone: "grey", icon: "question" }); // fewer than 3 phones: not public yet
    }
    if (r.status === "new" && r.kind === "help") chips.push({ text: "New", tone: "red", icon: "clock" });
    if (r.status === "being_handled") chips.push({ text: phone && r.is_mine ? "Mine" : "Being handled", tone: "yellow", icon: "user" });
    if (r.kind === "hazard" && r.may_be_gone) chips.push({ text: "May be gone: please check again", tone: "amber", icon: "alert" });
  }
  return (
    <span className="chips">
      {chips.map((c) => (
        <span key={c.text} className={`chip chip-${c.tone}`}>
          <MiniIcon name={c.icon} />
          {c.text}
        </span>
      ))}
    </span>
  );
}
