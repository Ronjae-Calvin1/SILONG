import type { ReactNode } from "react";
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

type HazardProps = {
  hazard: NearbyHazard;
  origin: { lat: number; lng: number } | null;
  hasUserLocation: boolean;
  facilities: Facility[];
  now: number;
  onClose: () => void;
  onSeeToo: (hazard: NearbyHazard) => void;
};

export function HazardCard({ hazard, origin, hasUserLocation, facilities, now, onClose, onSeeToo }: HazardProps) {
  const near = nearestFacility(facilities, hazard.latitude, hazard.longitude);
  const km = origin ? distanceKm(origin.lat, origin.lng, hazard.latitude, hazard.longitude) : null;
  return (
    <CardShell label={`Hazard: ${hazard.category ?? "Hazard"}`} onClose={onClose}>
      <p className="map-card-kicker map-card-kicker-hazard">Verified hazard</p>
      <h2 className="map-card-title">{hazard.category ?? "Hazard"}</h2>
      <ul className="map-card-facts">
        {near && <li>Near {near.name}</li>}
        {km !== null && (
          <li>
            {formatDistance(km)} from {hasUserLocation ? "you" : "the middle of the map"}
          </li>
        )}
        <li>{lastReportedText(hazard.last_reported_at, hazard.report_count, now)}</li>
      </ul>
      <p className="map-card-note">Checked by an Admin. This is the approximate spot, not the exact place.</p>
      <button type="button" className="map-card-btn" onClick={() => onSeeToo(hazard)}>
        I see this too
      </button>
    </CardShell>
  );
}

const STEPS: { status: ReportStatus; label: string }[] = [
  { status: "new", label: "New" },
  { status: "being_handled", label: "Being handled" },
  { status: "resolved", label: "Resolved" },
];

export function MyReportCard({ report, now, onClose }: { report: MyReportItem; now: number; onClose: () => void }) {
  const help = report.kind === "help";
  const step = STEPS.findIndex((s) => s.status === report.status);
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
      {help ? (
        <>
          <p className="map-card-note">Only Admins see this request. Only you see this pin.</p>
          <a className="map-card-btn map-card-btn-danger" href="tel:911">
            <Icon name="phone" size={18} />
            <span>Call 911</span>
          </a>
        </>
      ) : report.verified ? (
        <p className="map-card-note map-card-note-ok">Seen by people nearby. An Admin checked it.</p>
      ) : (
        <p className="map-card-note">Not shown to others yet. People nearby see it after an Admin checks it.</p>
      )}
    </CardShell>
  );
}
