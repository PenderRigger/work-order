"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/leads", label: "Leads" },
  { href: "/customers", label: "Customers" },
  { href: "/work-orders", label: "Work Orders" },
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
  const isPrint = pathname.includes("/print");
  const isLogin = pathname === "/login";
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
              {item.label}
            </Link>
          ))}
        </nav>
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
        <button className="btn ghost small" type="button" onClick={onSignOut} disabled={signingOut}>
          {signingOut ? "Signing out…" : "Sign Out"}
        </button>
      </div>
      <main className="main">{children}</main>
      <nav className="bottom-nav no-print">
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} className={active(item.href) ? "active" : ""}>
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
