// Phone: the bar at the top of a page opened from a list (a report, and later the More pages).
// A large back button (44 px) with a chevron, then the page title. It stays at the top while the page scrolls.
export default function PhonePageBar({ title, backLabel, onBack }: { title: string; backLabel: string; onBack: () => void }) {
  return (
    <header className="page-bar">
      <button type="button" className="page-bar-back" aria-label={backLabel} onClick={onBack}>
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </button>
      <p className="page-bar-title">{title}</p>
    </header>
  );
}
