"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/leads", label: "Leads" },
  { href: "/customers", label: "Customers" },
  { href: "/yards", label: "Yards" },
  { href: "/estimates", label: "Estimates" },
  { href: "/work-orders", label: "Work Orders" },
  { href: "/recordings", label: "Recordings" },
  { href: "/catalog", label: "Parts" },
  { href: "/map", label: "Map" },
  { href: "/calendar", label: "Calendar" },
  { href: "/settings", label: "Settings" },
];

async function signOut() {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = "/login";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const [unassignedCount, setUnassignedCount] = useState(0);
  const isPrint = pathname.includes("/print");
  const isLogin = pathname === "/login";

  useEffect(() => {
    if (isPrint || isLogin) return;
    let cancelled = false;
    async function loadCount() {
      try {
        const response = await fetch("/api/recordings/inbox");
        if (!response.ok) return;
        const data = (await response.json()) as { unassignedCount?: number };
        if (!cancelled) setUnassignedCount(Number(data.unassignedCount || 0));
      } catch {
        /* keep the last known count */
      }
    }
    loadCount();
    const id = window.setInterval(loadCount, 15000);
    window.addEventListener("recordings-changed", loadCount);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      window.removeEventListener("recordings-changed", loadCount);
    };
  }, [isPrint, isLogin, pathname]);

  if (isPrint || isLogin) return <>{children}</>;

  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  async function onSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">PS</div>
          <div>
            <h1>Penders Sailing Solutions</h1>
            <p>Work orders & rigging jobs</p>
          </div>
        </div>
        <nav>
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className={`nav-link ${active(item.href) ? "active" : ""}`}>
              <span>{item.label}</span>
              {item.href === "/recordings" && unassignedCount > 0 ? (
                <span className="nav-badge">{unassignedCount}</span>
              ) : null}
            </Link>
          ))}
        </nav>
        <ThemeToggle />
        <button className="btn ghost sidebar-signout" type="button" onClick={onSignOut} disabled={signingOut}>
          {signingOut ? "Signing out…" : "Sign Out"}
        </button>
      </aside>
      <div className="mobile-topbar no-print">
        <div className="brand">
          <div className="brand-mark">PS</div>
          <div>
            <h1>Penders Jobs</h1>
            <p>Field access</p>
          </div>
        </div>
        <div className="mobile-topbar-actions">
          <ThemeToggle compact />
          <button className="btn ghost small" type="button" onClick={onSignOut} disabled={signingOut}>
            {signingOut ? "Signing out…" : "Sign Out"}
          </button>
        </div>
      </div>
      <main className="main">
        {unassignedCount > 0 && pathname !== "/recordings" && pathname !== "/customers/new" ? (
          <div className="recording-banner no-print">
            <strong>
              {unassignedCount} new recording{unassignedCount === 1 ? "" : "s"} need{unassignedCount === 1 ? "s" : ""} a customer
            </strong>
            <Link className="btn gold small" href="/recordings?assign=1">Assign now</Link>
          </div>
        ) : null}
        {children}
      </main>
      <nav className="bottom-nav no-print">
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} className={active(item.href) ? "active" : ""}>
            {item.label}
            {item.href === "/recordings" && unassignedCount > 0 ? ` (${unassignedCount})` : ""}
          </Link>
        ))}
      </nav>
    </div>
  );
}
