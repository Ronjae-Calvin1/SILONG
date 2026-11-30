import { useEffect, useRef, useState } from "react";
import "./HazardsNearMe.css";

type Props = {
  placement: "desktop" | "phone";
  open: boolean;
  onToggle: () => void;
  count: number | null; // null = not loaded yet
  failed: boolean;
  hasUserLocation: boolean;
  locating: boolean;
};

// How long the little message stays after turning the button on.
const PILL_MS = 2500;

// "Hazards near me" button. Computer: a button with words. Phone: a round button with a number when on.
// The dashed circle is drawn by NearMeCircle.
export function HazardsNearMe({ placement, open, onToggle, count, failed, hasUserLocation, locating }: Props) {
  const [showPill, setShowPill] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function handleClick() {
    window.clearTimeout(timer.current);
    if (open) {
      setShowPill(false);
    } else {
      setShowPill(true);
      timer.current = window.setTimeout(() => setShowPill(false), PILL_MS);
    }
    onToggle();
  }

  const number = failed ? "?" : count === null ? "…" : String(count);
  const locationOff = !hasUserLocation && !locating;
  const pillVisible = open && showPill && (placement === "phone" || locationOff);

  return (
    <div className="hnm" data-placement={placement} data-open={open}>
      {pillVisible && (
        <p className="hnm-pill" role="status">
          {placement === "phone" && <strong>Hazards near me · {number}</strong>}
          {locationOff && <small>Location off: showing the middle of the map</small>}
        </p>
      )}
      <button type="button" className="hnm-btn" aria-pressed={open} aria-label="Hazards near me" onClick={handleClick}>
        <span className="hnm-mark" aria-hidden="true">
          !
        </span>
        <span className="hnm-label">Hazards near me{open ? ` · ${number}` : ""}</span>
        {open && (
          <span className="hnm-badge" aria-hidden="true">
            {number}
          </span>
        )}
      </button>
    </div>
  );
}