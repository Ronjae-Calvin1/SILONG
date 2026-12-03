import { useEffect, useRef, type ReactNode } from "react";
import type { AdminReport, Place } from "../api/types";
import Chips from "./Chips";
import MiniIcon from "./MiniIcon";
import { distanceText, isOpen, placeText, reportTitle, timeAgo } from "./format";

interface Props {
  report: AdminReport;
  places: Place[];
  unread?: boolean;
  selected?: boolean;
  phone?: boolean;
  onSelect: () => void;
  children?: ReactNode; // desktop: the details and actions of the selected card
}

export default function ReportCard({ report: r, places, unread = false, selected = false, phone = false, onSelect, children }: Props) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const dist = distanceText(r.distance_m);
  const closed = !isOpen(r);
  const isUnread = unread && !closed;
  const goneText = r.kind === "hazard" && r.gone_reports > 0 && !r.may_be_gone ? `${r.gone_reports} said it is gone` : null;
  return (
    <article ref={ref} className={`card card-${r.kind}${isUnread ? " card-unread" : ""}${selected ? " card-selected" : ""}${closed ? " card-closed" : ""}`}>
      <button type="button" className="card-head" onClick={onSelect} aria-expanded={selected}>
        <span className="card-top">
          <span className={`card-kind kind-${r.kind}`}>
            <MiniIcon name={r.kind === "help" ? "help" : "hazard"} />
            {r.kind === "help" ? "Needs help" : "Hazard"}
          </span>
          <span className="card-indicators">
            <Chips r={r} phone={phone} />
            {isUnread && <span className="card-unread-dot" role="img" aria-label="Not viewed yet" />}
          </span>
        </span>
        <strong className="card-title">{reportTitle(r)}</strong>
        <span className="card-place">
          {placeText(r, places)}
          {dist ? ` · ${dist}` : ""} · {timeAgo(r.created_at)}
        </span>
        {goneText && <span className="card-gone">{goneText}</span>}
      </button>
      {selected && children}
    </article>
  );
}
