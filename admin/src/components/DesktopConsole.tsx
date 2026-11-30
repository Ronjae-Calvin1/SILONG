import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../auth";
import { useSummary } from "../summary";
import logo from "../assets/silong-logo-white.png";
import LiveMapPage from "./LiveMapPage";
import PlacesPage from "./PlacesPage";
import ContentPage from "./ContentPage";
import AccountsPage from "./AccountsPage";
import UserMenu from "./UserMenu";

const COMING: { path: string; label: string; text: string }[] = [
  { path: "chatbot", label: "Chatbot", text: "Planned" },
];

export default function DesktopConsole() {
  const { user, signOut } = useAuth();
  const { summary } = useSummary(); // polled for the whole console, so the badge shows on every tab
  const pending = summary?.pending_places ?? 0;
  return (
    <div className="shell">
      <header className="topbar">
        <img className="topbar-logo" src={logo} alt="SILONG" />
        <span className="badge-admin">ADMIN</span>
        <nav className="tabs" aria-label="Admin sections">
          <NavLink to="/live-map">Live map</NavLink>
          <NavLink to="/facilities" aria-label={pending > 0 ? `Facilities, ${pending} waiting for approval` : undefined}>
            Facilities
            {pending > 0 && <em className="tab-badge">{pending}</em>}
          </NavLink>
          <NavLink to="/content">Content</NavLink>
          {COMING.map((c) => (
            <NavLink key={c.path} to={`/${c.path}`}>
              {c.label}
            </NavLink>
          ))}
          <NavLink to="/accounts">Accounts</NavLink>
        </nav>
        <UserMenu name={user?.name ?? ""} />
        <button className="btn btn-signout" onClick={signOut}>
          Sign out
        </button>
      </header>
      <main className="shell-main">
        <Routes>
          <Route path="/" element={<Navigate to="/live-map" replace />} />
          <Route path="/live-map" element={<LiveMapPage />} />
          <Route path="/facilities" element={<PlacesPage />} />
          <Route path="/content" element={<ContentPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          {/* The tab was called Places before: an old link or bookmark still works. */}
          <Route path="/places" element={<Navigate to="/facilities" replace />} />
          {COMING.map((c) => (
            <Route
              key={c.path}
              path={`/${c.path}`}
              element={
                <div className="coming">
                  <h1>{c.label}</h1>
                  <p>{c.text}</p>
                </div>
              }
            />
          ))}
          <Route path="*" element={<Navigate to="/live-map" replace />} />
        </Routes>
      </main>
    </div>
  );
}
