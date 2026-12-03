import { useState, type ReactNode } from "react";
import type { Facility, MyReportItem, NearbyHazard, ReportStatus } from "../types";
import { distanceKm, formatDistance, nearestFacility } from "./geo";
import { agoShort, lastReportedText, manilaTime } from "./hazardText";
import { Icon } from "./icons";
import { reportRef } from "./myActivity";
import "./HazardsNearMe.css";

function CardShell({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <section className="map-card" role="dialog" aria-label={label}>
      <button type="button" className="map-card-close" aria-label="Close" onClick={onClose}>
        <Icon name="close" size={20} />
      </button>
      {children}
    </section>
  );
}

type Where = {
  origin: { lat: number; lng: number } | null;
  hasUserLocation: boolean;
  facilities: Facility[];
  now: number;
};

// The facts of a public hazard: nearest facility, distance, last report time and number of reports.
function HazardFacts({ hazard, origin, hasUserLocation, facilities, now }: Where & { hazard: NearbyHazard }) {
  const near = nearestFacility(facilities, hazard.latitude, hazard.longitude);
  const km = origin ? distanceKm(origin.lat, origin.lng, hazard.latitude, hazard.longitude) : null;
  return (
    <ul className="map-card-facts">
      {near && <li>Near {near.name}</li>}
      {km !== null && (
        <li>
          {formatDistance(km)} from {hasUserLocation ? "you" : "the middle of the map"}
        </li>
      )}
      <li>{lastReportedText(hazard.last_reported_at, hazard.report_count, now)}</li>
    </ul>
  );
}

type HazardProps = Where & {
  hazard: NearbyHazard;
  onClose: () => void;
  onSeeToo: (hazard: NearbyHazard) => void;
  onGone: (hazard: NearbyHazard) => Promise<void>;
};

export function HazardCard({ hazard, origin, hasUserLocation, facilities, now, onClose, onSeeToo, onGone }: HazardProps) {
  const [working, setWorking] = useState(false);
  async function sendGone() {
    setWorking(true);
    try {
      await onGone(hazard);
    } finally {
      setWorking(false);
    }
  }
  return (
    <CardShell label={`Hazard: ${hazard.category ?? "Hazard"}`} onClose={onClose}>
      <p className="map-card-kicker map-card-kicker-hazard">Verified hazard</p>
      <h2 className="map-card-title">{hazard.category ?? "Hazard"}</h2>
      <HazardFacts hazard={hazard} origin={origin} hasUserLocation={hasUserLocation} facilities={facilities} now={now} />
      <p className="map-card-note">Checked by an Admin. This is the approximate spot, not the exact place.</p>
      <button type="button" className="map-card-btn" onClick={() => onSeeToo(hazard)}>
        I see this too
      </button>
      <button type="button" className="map-card-btn map-card-btn-light" disabled={working} onClick={sendGone}>
        It is gone
      </button>
    </CardShell>
  );
}

const STEPS: { status: ReportStatus; label: string }[] = [
  { status: "new", label: "New" },
  { status: "being_handled", label: "Being handled" },
  { status: "resolved", label: "Resolved" },
];

type MineProps = Where & {
  report: MyReportItem;
  hazard: NearbyHazard | null; // the public hazard this report belongs to, when it is in the nearby answer
  onClose: () => void;
  onCancel: (id: number) => Promise<void>;
};

// One card for your own pin: your tracker, and for a verified hazard also what everyone sees about it.
// No "I see this too": you already reported it.
export function MyReportCard({ report, hazard, origin, hasUserLocation, facilities, now, onClose, onCancel }: MineProps) {
  const help = report.kind === "help";
  const resolved = report.status === "resolved";
  const step = STEPS.findIndex((s) => s.status === report.status);
  const [asking, setAsking] = useState(false);
  const [working, setWorking] = useState(false);
  const canCancel = report.status === "new" && !report.verified;
  async function confirmCancel() {
    setWorking(true);
    try {
      await onCancel(report.id);
    } finally {
      setWorking(false);
      setAsking(false);
    }
  }
  return (
    <CardShell label={`Your report ${reportRef(report.id)}`} onClose={onClose}>
      <p className={`map-card-kicker ${help ? "map-card-kicker-help" : "map-card-kicker-hazard"}`}>
        Your {help ? "help request" : "hazard report"} · {reportRef(report.id)}
      </p>
      <h2 className="map-card-title">{report.category ?? "Report"}</h2>
      <ol className="map-card-steps" aria-label={`Status: ${report.label}`}>
        {STEPS.map((s, i) => (
          <li key={s.status} data-done={i <= step} data-current={i === step}>
            {s.label}
          </li>
        ))}
      </ol>
      <p className="map-card-meta">
        Sent {agoShort(report.created_at, now)} ({manilaTime(report.created_at, now)})
      </p>
      {hazard && !resolved && (
        <HazardFacts hazard={hazard} origin={origin} hasUserLocation={hasUserLocation} facilities={facilities} now={now} />
      )}
      {resolved ? (
        <p className="map-card-note">This is resolved. It stays on your map for a short time, then only in My Reports.</p>
      ) : help ? (
        <>
          <p className="map-card-note">Only Admins see this request. Only you see this pin.</p>
          <a className="map-card-btn map-card-btn-danger" href="tel:911">
            <Icon name="phone" size={18} />
            <span>Call 911</span>
          </a>
        </>
      ) : hazard ? (
        <p className="map-card-note map-card-note-ok">
          Checked by an Admin. This is the approximate spot, not the exact place.
        </p>
      ) : report.verified ? (
        <p className="map-card-note map-card-note-ok">Seen by people nearby. An Admin checked it.</p>
      ) : (
        <p className="map-card-note">Not shown to others yet. People nearby see it after an Admin checks it.</p>
      )}
      {canCancel &&
        (asking ? (
          <>
            <p className="map-card-note">Cancel this report?</p>
            <button type="button" className="map-card-btn map-card-btn-danger" disabled={working} onClick={confirmCancel}>
              Yes, cancel it
            </button>
            <button type="button" className="map-card-btn" disabled={working} onClick={() => setAsking(false)}>
              No
            </button>
          </>
        ) : (
          <button type="button" className="map-card-btn" onClick={() => setAsking(true)}>
            Cancel report
          </button>
        ))}
    </CardShell>
  );
}