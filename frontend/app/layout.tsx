import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/600.css";
import "./globals.css";

import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { cssTimings } from "@/lib/motion";
import { Providers } from "./providers";

export const metadata: Metadata = { title: "Credit Desk" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" style={cssTimings as CSSProperties}>
      <body className="bg-desk text-ink-navy font-body antialiased">
        <Providers>
          <div className="min-h-screen flex flex-col">
            <SiteHeader />
            {children}
          </div>
        </Providers>
      </body>
    </html>
  );
}
