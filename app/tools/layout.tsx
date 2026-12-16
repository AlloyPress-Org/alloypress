import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { HUB_APP_INIT } from "@/components/tools/hub/hubAppMode";
import InstallToast from "@/components/tools/InstallToast";
import ManifestLink from "@/components/tools/ManifestLink";
import OfflineScreen from "@/components/tools/OfflineScreen";
import PwaRegister from "@/components/tools/PwaRegister";

// ONE app for every /tools page: installing from any tool page installs "AlloyPress Tools",
// and the app always opens on the /tools home (start_url in /tools.webmanifest).
export const metadata: Metadata = {
  manifest: "/tools.webmanifest",
  appleWebApp: { capable: true, title: "AP Tools", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#080d0a",
};

/* The installed app needs internet; offline it shows a clean offline screen.
   Only the /tools home gets the native app look (see components/tools/hub). Tool pages = website. */
export default function ToolsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {/* Runs before first paint: marks <html> when this is the installed app (or /tools?app=1 preview) */}
      <script dangerouslySetInnerHTML={{ __html: HUB_APP_INIT }} />
      {children}
      <OfflineScreen />
      <InstallToast />
      <ManifestLink />
      <PwaRegister />
    </>
  );
}