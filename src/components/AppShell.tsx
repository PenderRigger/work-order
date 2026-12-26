"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPrint = pathname.includes("/print");
  if (isPrint) return <>{children}</>;

  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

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
      </aside>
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
