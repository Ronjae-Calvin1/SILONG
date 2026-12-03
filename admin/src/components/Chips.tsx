import type { AdminReport } from "../api/types";
import MiniIcon from "./MiniIcon";
import { reportChips } from "./format";

// Chip for the status, or for the hazard state; "Mine" for a report you took (phone and computer).
// `phone` is kept so the callers need no change; the chips are the same on both.
export default function Chips({ r }: { r: AdminReport; phone?: boolean }) {
  return (
    <span className="chips">
      {reportChips(r).map((c) => (
        <span key={c.text} className={`chip chip-${c.tone}`}>
          <MiniIcon name={c.icon} />
          {c.text}
        </span>
      ))}
    </span>
  );
}
