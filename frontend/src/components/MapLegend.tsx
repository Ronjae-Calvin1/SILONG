import "./MapLegend.css";

const PINS = [
  { status: "open", label: "Open" },
  { status: "almost-full", label: "Almost Full" },
  { status: "full", label: "Full" },
  { status: "closed", label: "Closed" },
] as const;

export function MapLegend() {
  return (
    <div className="maplegend">
      <ul className="maplegend-list" aria-label="What the map colors mean">
        {PINS.map((pin) => (
          <li key={pin.status} className="maplegend-item">
            <span className="maplegend-dot" data-status={pin.status} aria-hidden="true" />
            {pin.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
