import type { Facility, PlaceAdmin } from "../api/types";
import { centerTypeText, dateTime, distanceText, statusLabel, timeAgo, TYPE_LABEL } from "./format";
import { duplicateOther, type PlaceLists } from "./usePlaces";

export function DuplicateBox({ place, lists, onShow }: { place: PlaceAdmin; lists: PlaceLists; onShow?: (view: "pending" | "map" | "removed", id: number) => void }) {
  const d = place.possible_duplicate;
  if (!d) return null;
  const { facility, pending } = duplicateOther(place, lists);
  let state: string;
  let view: "pending" | "map" | "removed" | null = null;
  if (d.removed) {
    state = "It was removed. Restoring it (under Removed) may be better than approving a second one.";
    view = lists.removed.some((r) => r.id === d.id) ? "removed" : null;
  } else if (d.approval_status === "pending") {
    state = pending ? `It is also waiting for approval (sent ${timeAgo(pending.submitted_at)}).` : "It is also waiting for approval.";
    view = pending ? "pending" : null;
  } else {
    state = "It is already on the map.";
    view = facility ? "map" : null;
  }
  return (
    <div className="dup-box" role="note">
      <strong>
        Possible duplicate: “{d.name}”, {distanceText(d.distance_m)} away
      </strong>
      <span>{state}</span>
      {facility && (
        <span>
          {facility.address ?? "No address"}
          {facility.status ? ` · ${statusLabel(facility.status.status)}` : ""}
          {facility.max_capacity != null ? ` · capacity ${facility.max_capacity}` : ""}
        </span>
      )}
      {pending && (
        <span>
          {pending.barangay ?? "No barangay"} · {centerTypeText(pending.center_type)} · capacity {pending.max_capacity}
        </span>
      )}
      {onShow && view && (
        <button className="link-btn" onClick={() => onShow(view, d.id)}>
          Show the other place
        </button>
      )}
    </div>
  );
}

const text = (v: string | null | undefined) => (v && v.trim() ? v : "Not given");

// The full details of an added place (pending or rejected). Contact and exact location are for Admins only.
export function PlaceAdminDetails({ p }: { p: PlaceAdmin }) {
  return (
    <dl className="details">
      <div>
        <dt>Type</dt>
        <dd>Evacuation center · {centerTypeText(p.center_type)}</dd>
      </div>
      <div>
        <dt>Barangay</dt>
        <dd>{text(p.barangay)}</dd>
      </div>
      <div>
        <dt>Address</dt>
        <dd>{text(p.address)}</dd>
      </div>
      <div>
        <dt>Contact (Admins only)</dt>
        <dd>{text(p.contact)}</dd>
      </div>
      <div>
        <dt>Capacity</dt>
        <dd>{p.max_capacity} people</dd>
      </div>
      <div>
        <dt>Note</dt>
        <dd>{text(p.note)}</dd>
      </div>
      <div>
        <dt>Location</dt>
        <dd>
          {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}
        </dd>
      </div>
      <div>
        <dt>Sent</dt>
        <dd>
          {timeAgo(p.submitted_at)} ({dateTime(p.submitted_at)})
        </dd>
      </div>
      {p.approval_status === "rejected" && (
        <>
          <div>
            <dt>Rejected</dt>
            <dd>
              {p.reviewed_by ? `by ${p.reviewed_by}` : ""} {dateTime(p.reviewed_at)}
            </dd>
          </div>
          <div>
            <dt>Reason</dt>
            <dd>{text(p.reject_reason)}</dd>
          </div>
        </>
      )}
    </dl>
  );
}

// A place on the map (GET /api/facilities) and its latest status.
export function FacilityDetails({ f }: { f: Facility }) {
  const s = f.status;
  return (
    <dl className="details">
      <div>
        <dt>Type</dt>
        <dd>
          {TYPE_LABEL[f.type] ?? f.type}
          {f.center_type ? ` · ${centerTypeText(f.center_type)}` : ""}
          {f.source === "user" ? " · added through the app" : ""}
        </dd>
      </div>
      <div>
        <dt>Address</dt>
        <dd>{text(f.address)}</dd>
      </div>
      <div>
        <dt>Contact</dt>
        <dd>{text(f.contact)}</dd>
      </div>
      {f.notes && (
        <div>
          <dt>Note</dt>
          <dd>{f.notes}</dd>
        </div>
      )}
      <div>
        <dt>Location</dt>
        <dd>
          {f.latitude.toFixed(5)}, {f.longitude.toFixed(5)}
        </dd>
      </div>
      {f.type === "evacuation_center" && (
        <div>
          <dt>Capacity</dt>
          <dd>{f.max_capacity != null ? `${f.max_capacity} people` : "Not known"}</dd>
        </div>
      )}
      <div>
        <dt>Latest status</dt>
        <dd>
          {s ? (
            <>
              {statusLabel(s.status)}
              {s.people_inside != null ? ` · ${s.people_inside} inside` : ""}
              {s.resources.length > 0 ? ` · has ${s.resources.join(", ")}` : ""} · {timeAgo(s.updated_at)} · {s.source_label}
              {s.is_outdated ? " · outdated" : ""}
              {s.note ? ` · “${s.note}”` : ""}
            </>
          ) : (
            "No status yet"
          )}
        </dd>
      </div>
    </dl>
  );
}
