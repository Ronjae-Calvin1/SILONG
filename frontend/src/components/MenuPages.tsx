import { useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "../api/client";
import type { SupportContact } from "../types";
import { Icon } from "./icons";
import { reportRef, type MyPlacesState, type MyReportsState, type PlaceStatus } from "./myActivity";
import { timeAgo } from "./statusInfo";
import "./HamburgerMenu.css";

// "activity" = phone (one page with two tabs). "reports" and "places" = desktop (one page each).
export type MenuPage = "activity" | "reports" | "places" | "about" | "faq";

// Support contact details are set by an Admin and read from the server (GET /api/support-contact).
// A value that is not set comes back as null, and the page says "not set yet" instead of inventing one.
type SupportState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; contact: SupportContact };

async function fetchSupport(): Promise<SupportState> {
  try {
    const contact = await api.getSupportContact();
    return { kind: "ready", contact };
  } catch {
    return { kind: "error" };
  }
}

// Frame shared by every page opened from the menu: blue bar with a back arrow, scrolling body.
function PageShell({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <section className="hm-page" aria-label={title}>
      <header className="hm-page-header">
        <button type="button" className="hm-back" aria-label="Back to menu" onClick={onBack} data-autofocus>
          <Icon name="chevronLeft" size={26} />
        </button>
        <h2 className="hm-page-title">{title}</h2>
      </header>
      <div className="hm-page-body">{children}</div>
    </section>
  );
}

// ---------- About SILONG ----------
export function AboutPage({ onBack }: { onBack: () => void }) {
  return (
    <PageShell title="About SILONG" onBack={onBack}>
      <div className="hm-prose">
        <p>
          SILONG (Safety, Information, Location, and Operations Network Guide) helps people in Batangas City during a
          storm or other emergency.
        </p>
        <p>
          It shows where the nearest hospitals, clinics and evacuation centers are, and whether those facilities are open,
          busy or full. Anyone can use the map and update a facility&rsquo;s status. There is no sign-up and no login.
        </p>
        <p>Official advisories from PAGASA, NDRRMC and the city always come first.</p>
        <p className="hm-prose-small">Map data &copy; OpenStreetMap contributors. Base map &copy; MapTiler.</p>
      </div>
    </PageShell>
  );
}

// ---------- FAQs and help (+ Contact support) ----------
const FAQS: { q: string; a: string }[] = [
  {
    q: "How do I know a facility has space?",
    a: "Tap its pin. You see the status, how full it is, and when it was last updated.",
  },
  {
    q: "Who updates the status?",
    a: "Anyone. There are no accounts: tap a pin, then Update status. The newest report is the one shown, with the time it was sent.",
  },
  {
    q: "Why does a pin look faded?",
    a: "Its last update is more than 6 hours old, so the status may be outdated. Faded pins have a dashed ring and say “May be outdated” in their details.",
  },
  {
    q: "What does “I need help” do?",
    a: "It is the option in the Report form for when you need help yourself. It is meant for Admins only and is never shown on the map. In danger? Call 911 first.",
  },
  {
    q: "Is my location shared?",
    a: "Your location is used on your phone to show where you are and to sort facilities by distance. When you send a report, the spot you choose (your GPS location or a point on the map) is saved with that report.",
  },
  {
    q: "Can I add or hide a facility?",
    a: "Yes, for evacuation centers. Use Add evac to put a center on the map. Use Hide on this phone to hide a center only on your phone: other people still see it, and you can show it again from this menu. Hospitals and clinics cannot be hidden.",
  },
];

export function FaqPage({ onBack }: { onBack: () => void }) {
  const [open, setOpen] = useState<number | null>(0);

  // Ask the server for the support contact when this page opens.
  const [support, setSupport] = useState<SupportState>({ kind: "loading" });
  useEffect(() => {
    let stillHere = true;
    fetchSupport().then((result) => {
      if (stillHere) setSupport(result);
    });
    return () => {
      stillHere = false;
    };
  }, []);
  function retrySupport() {
    setSupport({ kind: "loading" });
    fetchSupport().then(setSupport);
  }
  const email = support.kind === "ready" ? support.contact.support_email : null;
  const phone = support.kind === "ready" ? support.contact.support_number : null;

  return (
    <PageShell title="FAQs and help" onBack={onBack}>
      <ul className="hm-faq">
        {FAQS.map((item, i) => {
          const isOpen = open === i;
          return (
            <li className="hm-faq-item" key={item.q}>
              <h3 className="hm-faq-heading">
                <button
                  type="button"
                  className="hm-faq-q"
                  aria-expanded={isOpen}
                  aria-controls={`hm-faq-a-${i}`}
                  onClick={() => setOpen(isOpen ? null : i)}
                >
                  <span>{item.q}</span>
                  <Icon name={isOpen ? "chevronUp" : "plus"} size={22} />
                </button>
              </h3>
              {isOpen && (
                <p className="hm-faq-a" id={`hm-faq-a-${i}`}>
                  {item.a}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <section className="hm-support" aria-labelledby="hm-support-title">
        <h3 className="hm-support-title" id="hm-support-title">
          Contact support
        </h3>
        <p className="hm-support-text">For problems with the app. For emergencies, call 911.</p>

        {support.kind === "loading" && <p className="hm-support-unset">Loading contact details…</p>}

        {support.kind === "error" && (
          <div role="alert">
            <p className="hm-error-text">Couldn't load the contact details.</p>
            <button type="button" className="hm-retry" onClick={retrySupport}>
              Try again
            </button>
          </div>
        )}

        {support.kind === "ready" && (
          <>
            <div className="hm-support-row">
              <Icon name="mail" size={22} />
              {email ? (
                <a className="hm-support-link" href={`mailto:${email}`}>
                  {email}
                </a>
              ) : (
                <span className="hm-support-unset">Email not set yet</span>
              )}
            </div>
            <div className="hm-support-row">
              <Icon name="phone" size={22} />
              {phone ? (
                <a className="hm-support-link" href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
                  {phone}
                </a>
              ) : (
                <span className="hm-support-unset">Phone number not set yet</span>
              )}
            </div>
          </>
        )}

        <p className="hm-support-foot">Contact details are set by an Admin.</p>
      </section>
    </PageShell>
  );
}

// ---------- My reports / My suggested places ----------
// Suggested places are still remembered by this phone, so their list keeps this note.
const KEPT_NOTE = "This list is kept on this phone. Clearing your browser data removes it.";
// Reports now come from the server, which deletes them after 30 days.
const REPORTS_NOTE = "Reports are removed after 30 days.";

// The list of reports sent from this phone (used by the phone tab and the desktop page).
// It shows one of: "Loading…", an error with a Try again button, "no reports yet", or the list.
function ReportsList({
  reports,
  onRetry,
  onChanged,
}: {
  reports: MyReportsState;
  onRetry: () => void;
  onChanged: () => void;
}) {
  const [now] = useState(() => Date.now());
  const [asking, setAsking] = useState<number | null>(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function say(text: string) {
    setMessage(text);
    window.setTimeout(() => setMessage(null), 4000);
  }

  async function cancel(id: number) {
    setWorking(true);
    try {
      const done = await api.cancelReport(id);
      say(done.message);
      onChanged();
    } catch (e) {
      if (e instanceof ApiError) {
        say(e.detail);
        // 409 or 404 means the status moved; read the list again.
        if (e.status === 409 || e.status === 404) onChanged();
      } else {
        say("Could not cancel. Check your connection and try again.");
      }
    } finally {
      setWorking(false);
      setAsking(null);
    }
  }

  if (reports.kind === "loading") {
    return <p className="hm-empty-page">Loading your reports…</p>;
  }

  if (reports.kind === "error") {
    return (
      <div className="hm-empty-page" role="alert">
        <p className="hm-error-text">{reports.message}</p>
        <button type="button" className="hm-retry" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }

  if (reports.reports.length === 0) {
    return <p className="hm-empty-page">You have not sent any reports from this phone.</p>;
  }

  return (
    <>
      {message && (
        <p className="hm-note" role="status">
          {message}
        </p>
      )}
      <ul className="hm-items">
      {reports.reports.map((r) => (
        <li className={`hm-item hm-item-report hm-kind-${r.kind}`} key={r.id}>
          <div className="hm-item-top">
            <span className="hm-item-tag">{r.kind === "help" ? "Needs help" : "Hazard"}</span>
            <span className={`hm-item-status hm-status-${r.status}`}>{r.label}</span>
          </div>
          <p className="hm-item-title">{r.category || "Report"}</p>
          <p className="hm-item-meta">
            Sent {timeAgo(r.created_at, now)} · {reportRef(r.id)}
          </p>
          {r.status === "new" && !r.verified && (
            asking === r.id ? (
              <div className="hm-cancel-row">
                <span>Cancel this report?</span>
                <button type="button" className="hm-retry" disabled={working} onClick={() => cancel(r.id)}>
                  Yes, cancel it
                </button>
                <button type="button" className="hm-retry" disabled={working} onClick={() => setAsking(null)}>
                  No
                </button>
              </div>
            ) : (
              <button type="button" className="hm-retry hm-cancel-btn" onClick={() => setAsking(r.id)}>
                Cancel report
              </button>
            )
          )}
        </li>
      ))}
      </ul>
    </>
  );
}

// The words shown on the badge of a suggested place, for each status.
const PLACE_LABEL: Record<PlaceStatus, string> = {
  pending: "Waiting for approval",
  approved: "On the map",
  gone: "Not on the map",
};

// The list of evacuation centers added from this phone, with their status from the server.
function PlacesList({ places, onRetry }: { places: MyPlacesState; onRetry: () => void }) {
  const [now] = useState(() => Date.now());

  if (places.kind === "loading") {
    return <p className="hm-empty-page">Loading your facilities…</p>;
  }

  if (places.kind === "error") {
    return (
      <div className="hm-empty-page" role="alert">
        <p className="hm-error-text">{places.message}</p>
        <button type="button" className="hm-retry" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }

  if (places.places.length === 0) {
    return <p className="hm-empty-page">You have not suggested any facilities from this phone.</p>;
  }

  return (
    <ul className="hm-items">
      {places.places.map((p) => (
        // A place waiting for approval gets a dashed border, like pending places on the map.
        <li className={p.status === "pending" ? "hm-item hm-item-pending" : "hm-item"} key={p.id}>
          <div className="hm-item-top">
            <span className="hm-item-tag">{p.kind}</span>
            <span className={`hm-item-status hm-status-${p.status}`}>{PLACE_LABEL[p.status]}</span>
          </div>
          <p className="hm-item-title">{p.name}</p>
          {p.savedAt && <p className="hm-item-meta">Added {timeAgo(p.savedAt, now)}</p>}
          {p.status === "gone" && (
            <p className="hm-item-meta">An Admin did not approve it or removed it from the map.</p>
          )}
        </li>
      ))}
    </ul>
  );
}

// Desktop: My Reports (your reports, its own page, no tabs)
export function MyReportsPage({
  reports,
  onRetry,
  onChanged,
  onBack,
}: {
  reports: MyReportsState;
  onRetry: () => void;
  onChanged: () => void;
  onBack: () => void;
}) {
  return (
    <PageShell title="My Reports" onBack={onBack}>
      <h3 className="hm-section-title">Reports you sent</h3>
      <ReportsList reports={reports} onRetry={onRetry} onChanged={onChanged} />
      <p className="hm-note hm-note-page">{REPORTS_NOTE}</p>
    </PageShell>
  );
}

// Desktop: My Suggested Places (its own page, no tabs)
export function MyPlacesPage({
  places,
  onRetryPlaces,
  onBack,
}: {
  places: MyPlacesState;
  onRetryPlaces: () => void;
  onBack: () => void;
}) {
  return (
    <PageShell title="My Suggested Facilities" onBack={onBack}>
      <h3 className="hm-section-title">Facilities you suggested</h3>
      <PlacesList places={places} onRetry={onRetryPlaces} />
      <p className="hm-note hm-note-page">{KEPT_NOTE}</p>
    </PageShell>
  );
}

// Phone: My Suggested Places and Reports (one page, two tabs)
export function MyActivityPage({
  reports,
  onRetry,
  onChanged,
  places,
  onRetryPlaces,
  onBack,
}: {
  reports: MyReportsState;
  onRetry: () => void;
  onChanged: () => void;
  places: MyPlacesState;
  onRetryPlaces: () => void;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<"reports" | "places">("reports");
  // The number on the Reports tab. While loading (or after an error) we don't know it yet.
  const reportCount = reports.kind === "ready" ? reports.reports.length : "…";
  const placeCount = places.kind === "ready" ? places.places.length : "…";

  return (
    <PageShell title="My Reports and facilities" onBack={onBack}>
      <div className="hm-tabs" role="tablist" aria-label="My Reports and places">
        <button
          type="button"
          role="tab"
          id="hm-tab-reports"
          aria-selected={tab === "reports"}
          aria-controls="hm-panel"
          className="hm-tab"
          onClick={() => setTab("reports")}
        >
          My Reports <span className="hm-tab-count">{reportCount}</span>
        </button>
        <button
          type="button"
          role="tab"
          id="hm-tab-places"
          aria-selected={tab === "places"}
          aria-controls="hm-panel"
          className="hm-tab"
          onClick={() => setTab("places")}
        >
          Facilities <span className="hm-tab-count">{placeCount}</span>
        </button>
      </div>

      <div id="hm-panel" role="tabpanel" aria-labelledby={tab === "reports" ? "hm-tab-reports" : "hm-tab-places"}>
        {tab === "reports" ? (
          <>
            <ReportsList reports={reports} onRetry={onRetry} onChanged={onChanged} />
            <p className="hm-note hm-note-page">{REPORTS_NOTE}</p>
          </>
        ) : (
          <>
            <PlacesList places={places} onRetry={onRetryPlaces} />
            <p className="hm-note hm-note-page">{KEPT_NOTE}</p>
          </>
        )}
      </div>
    </PageShell>
  );
}