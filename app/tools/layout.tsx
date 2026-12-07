import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import ManifestLink from "@/components/tools/ManifestLink";
import OfflineScreen from "@/components/tools/OfflineScreen";
import PwaRegister from "@/components/tools/PwaRegister";

// The <link rel="manifest"> is set per page by <ManifestLink /> (one app per tool).
export const metadata: Metadata = {
  appleWebApp: { capable: true, title: "AP Tools", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#080d0a",
};

/* The installed app is the same as the website. It needs internet; offline it shows a clean offline screen. */
export default function ToolsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <OfflineScreen />
      <ManifestLink />
      <PwaRegister />
    </>
  );
}