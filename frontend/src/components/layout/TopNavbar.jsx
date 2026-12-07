import { useEffect, useState } from "react";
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
    <span className="glass-num text-xs text-theme-text-muted">
      {now.toLocaleTimeString([], { hour12: false })}
    </span>
  );
}

export default function TopNavbar() {
  // Check if user is authenticated
  const isAuthenticated = !!sessionStorage.getItem("auth_credentials");

  return (
    <header className="sticky top-0 z-20 glass-topbar">
      <div className="flex items-center justify-between px-3 sm:px-6 py-2 gap-2 sm:gap-3">
        {/* Left padding leaves room for the sidebar toggle on small screens */}
        <div className="flex items-center gap-2.5 pl-12 md:pl-14 2xl:pl-0">
          <span className="glass-live-dot" />
          <span className="glass-label hidden sm:inline text-theme-primary font-semibold">
            Komandorr
          </span>
          <span className="hidden sm:inline text-theme-text-muted opacity-40">
            /
          </span>
          <LiveClock />
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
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
