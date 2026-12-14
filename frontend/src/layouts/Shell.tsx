import { ConnectionNotice, PageRecovery } from "../app/Recovery";
import { LiveContext, useLive } from "../features/notifications/live";
import { InboxLink } from "../features/notifications/Inbox";
import { useAccount, useSessionSync } from "../features/auth/session";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Activity, Menu, X } from "lucide-react";
import { MotionConfig, motion } from "framer-motion";
import { Preferences } from "../components/Preferences";
import { Action } from "../components/Controls";
const routes: Record<string, string> = {
  "/": "Home",
  "/explore": "Explore",
  "/reports": "Reports",
  "/how-it-works": "How it works",
  "/guide": "Status guide",
};
const titles: Record<string, string> = {
  ...routes,
  "/report": "Add a report",
  "/notifications": "Notifications",
  "/profile": "My profile",
  "/admin": "Administration",
  "/admin/users": "User directory",
  "/admin/audit": "Audit log",
  "/admin/facilities": "Manage facilities",
  "/admin/reports": "Moderation",
  "/login": "Sign in",
  "/register": "Create account",
  "/status": "Service readiness",
};
export function Shell() {
  useSessionSync();
  const { data: account } = useAccount();
  const live = useLive(account?.id);
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const { pathname, hash, key } = useLocation();
  const first = useRef(pathname);
  useEffect(() => {
    document.title =
      (titles[pathname] ??
        (pathname.startsWith("/reports/")
          ? pathname.endsWith("/edit")
            ? "Edit report"
            : "Report details"
          : pathname.startsWith("/facilities/")
            ? "Facility details"
            : pathname.startsWith("/admin/facilities/")
              ? "Manage facility"
              : "Page not found")) + " · AccessPlus";
    const target = document.getElementById(hash.slice(1));
    if (target) {
      target.focus();
      target.scrollIntoView({ block: "center" });
    } else if (pathname !== first.current) {
      window.scrollTo(0, 0);
      document.getElementById("content")?.focus({ preventScroll: true });
    }
    first.current = pathname;
  }, [pathname, hash, key]);
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header
        className="mast"
        onKeyDown={(e) => {
          if (open && e.key === "Escape") {
            setOpen(false);
            toggle.current?.focus();
          }
        }}
      >
        <div className="wrap bar">
          <Link to="/" className="brand" onClick={() => setOpen(false)}>
            <img width="40" height="40" alt="" src="/mark.svg" />
            AccessPlus
          </Link>
          <Action
            className="icon menu"
            ref={toggle}
            aria-expanded={open}
            aria-controls="navigation"
            aria-label={open ? "Close navigation" : "Open navigation"}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </Action>
          <nav aria-label="Main" id="navigation" className={open ? "open" : ""}>
            {Object.entries({
              ...routes,
              ...(account
                ? { "/profile": "My profile" }
                : { "/login": "Sign in" }),
            }).map(([to, label]) => (
              <NavLink key={to} to={to} onClick={() => setOpen(false)}>
                {({ isActive }) => (
                  <>
                    {label}
                    {isActive && (
                      <motion.span className="underline" layoutId="current" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          {account ? (
            <div className="account-tools">
              <InboxLink
                live={live}
                user={account.id}
                key={account.id}
                close={() => setOpen(false)}
              />
              <Preferences />
            </div>
          ) : (
            <Preferences />
          )}
        </div>
      </header>
      <ConnectionNotice />
      <main id="content" tabIndex={-1}>
        <LiveContext.Provider value={live}>
          <PageRecovery key={pathname}>
            <Outlet />
          </PageRecovery>
        </LiveContext.Provider>
      </main>
      <footer>
        <div className="wrap flex flex-wrap items-center justify-between gap-4">
          <span>© AccessPlus</span>
          <Link to="/status">
            <Activity />
            Service status
          </Link>
        </div>
      </footer>
    </MotionConfig>
  );
}
