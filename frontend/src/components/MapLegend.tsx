import { useEffect, useState } from "react";
import "./MapLegend.css";

const STATUSES = [
  { status: "open", label: "Open" },
  { status: "almost-full", label: "Almost full" },
  { status: "full", label: "Full" },
  { status: "closed", label: "Closed" },
  { status: "unknown", label: "No status yet" },
] as const;

const DESKTOP = "(min-width: 1024px)";

// The map Legend, built like the admin console's: a header with a chevron that folds it, then sections.
// Computer: a card at the top right of the map, open at first (a side panel covers it while open).
// Phone: a chip in the dock above the weather strip, folded at first; the list opens upward.
// Every color has its word beside it; the colors come from the same CSS variables as the pins.
export function MapLegend() {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches);
  const [open, setOpen] = useState(() => window.matchMedia(DESKTOP).matches);

  useEffect(() => {
    const query = window.matchMedia(DESKTOP);
    const onChange = () => setDesktop(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  // The chevron points where the list goes: up to fold on the computer, up to open on the phone.
  const chevron = desktop ? (open ? "▴" : "▾") : open ? "▾" : "▴";

  return (
    <div className="maplegend" data-open={open}>
      <button type="button" className="maplegend-toggle" aria-expanded={open} aria-controls="maplegend-body" onClick={() => setOpen((v) => !v)}>
        Legend
        <span className="maplegend-chevron" aria-hidden="true">
          {chevron}
        </span>
      </button>
      {open && (
        <div className="maplegend-body" id="maplegend-body">
          <p className="maplegend-title">Facility status</p>
          <ul className="maplegend-list">
            {STATUSES.map((s) => (
              <li key={s.status} className="maplegend-item">
                <span className="maplegend-dot" data-status={s.status} aria-hidden="true" />
                {s.label}
              </li>
            ))}
          </ul>
          <p className="maplegend-title">Hazards</p>
          <ul className="maplegend-list">
            <li className="maplegend-item maplegend-desktop-only">
              <span className="maplegend-hazard" data-state="unconfirmed" aria-hidden="true">
                !
              </span>
              Unconfirmed
            </li>
            <li className="maplegend-item maplegend-desktop-only">
              <span className="maplegend-hazard" data-state="verified" aria-hidden="true">
                !
              </span>
              Verified
            </li>
            <li className="maplegend-item maplegend-phone-only">
              <span className="maplegend-hazard" data-state="verified" aria-hidden="true">
                !
              </span>
              Hazard
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
