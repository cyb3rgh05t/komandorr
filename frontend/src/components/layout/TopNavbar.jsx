import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import ThemeDropdown from "../ThemeDropdown";
import LanguageDropdown from "../LanguageDropdown";
import UserDropdown from "../UserDropdown";

function LiveClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <span className="gf-num text-xs text-theme-text-muted">
      {now.toLocaleTimeString([], { hour12: false })}
    </span>
  );
}

// "/vod-streams-history" -> "Vod Streams History"
function humanize(segment) {
  return decodeURIComponent(segment)
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function TopNavbar() {
  // Check if user is authenticated
  const isAuthenticated = !!sessionStorage.getItem("auth_credentials");
  const { pathname } = useLocation();
  const crumbs = pathname.split("/").filter(Boolean).map(humanize);
  if (crumbs.length === 0) crumbs.push("Dashboard");

  return (
    <header className="sticky top-0 z-20 gf-topbar">
      <div className="flex items-center justify-between px-3 sm:px-6 py-2 gap-2 sm:gap-3">
        {/* Left padding leaves room for the sidebar toggle on small screens */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 min-w-0 pl-12 md:pl-14 2xl:pl-0 text-sm"
        >
          <span className="gf-live-dot shrink-0" />
          <span className="text-theme-text-muted hidden sm:inline">
            Komandorr
          </span>
          {crumbs.map((crumb, i) => (
            <span key={`${crumb}-${i}`} className="flex items-center gap-2 min-w-0">
              <span className="text-theme-text-muted opacity-50">/</span>
              <span
                className={`truncate ${
                  i === crumbs.length - 1
                    ? "text-theme-text font-medium"
                    : "text-theme-text-muted"
                }`}
              >
                {crumb}
              </span>
            </span>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <LiveClock />

          {/* Language Switcher */}
          <LanguageDropdown />

          {/* Theme Switcher */}
          <ThemeDropdown />

          {/* User Menu - Only show if authenticated */}
          {isAuthenticated && <UserDropdown />}
        </div>
      </div>
    </header>
  );
}
