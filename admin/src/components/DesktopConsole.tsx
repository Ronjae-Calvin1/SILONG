import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../auth";
import { useSummary } from "../summary";
import { useFacilityUpdates } from "../facilityUpdates";
import logo from "../assets/silong-logo-white.png";
import LiveMapPage from "./LiveMapPage";
import PlacesPage from "./PlacesPage";
import ContentPage from "./ContentPage";
import AccountsPage from "./AccountsPage";
import UserMenu from "./UserMenu";

export default function DesktopConsole() {
  const { user, signOut } = useAuth();
  const { summary } = useSummary(); // polled for the whole console, so the badge shows on every tab
  const pending = summary?.pending_places ?? 0;
  const { newCount } = useFacilityUpdates(); // facility statuses this Admin has not opened yet
  return (
    <div className="shell">
      <header className="topbar">
        <img className="topbar-logo" src={logo} alt="SILONG" />
        <span className="badge-admin">ADMIN</span>
        <nav className="tabs" aria-label="Admin sections">
          <NavLink to="/live-map">Live map</NavLink>
          <NavLink
            to="/facilities"
            aria-label={
              pending > 0 || newCount > 0
                ? ["Facilities", pending > 0 ? `${pending} waiting for approval` : "", newCount > 0 ? `${newCount} new status updates` : ""].filter(Boolean).join(", ")
                : undefined
            }
          >
            Facilities
            {pending > 0 && <em className="tab-badge" title="Waiting for approval">{pending}</em>}
            {newCount > 0 && <em className="tab-badge tab-badge-new" title="New status updates">{newCount} new</em>}
          </NavLink>
          <NavLink to="/content">Content</NavLink>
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
          <Route path="*" element={<Navigate to="/live-map" replace />} />
        </Routes>
      </main>
    </div>
  );
}
