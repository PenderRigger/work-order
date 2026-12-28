import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/AppShell";
import { THEME_KEY } from "@/lib/theme";
import "./globals.css";

const themeBoot = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="dark"||t==="light"){document.documentElement.setAttribute("data-theme",t);}else{document.documentElement.setAttribute("data-theme","light");}}catch(e){document.documentElement.setAttribute("data-theme","light");}})();`;

export const metadata: Metadata = {
  title: "Penders Sailing Solutions",
  description: "Work order and job management for mobile marine rigging and sailmaking.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Penders Jobs",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0A1B2E",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
