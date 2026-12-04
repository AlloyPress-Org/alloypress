import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import ManifestLink from "@/components/tools/ManifestLink";
import PwaRegister from "@/components/tools/PwaRegister";
import AppShell from "@/components/tools/app/AppShell";
import { APP_MODE_INIT } from "@/components/tools/app/appSettings";
import { liveTools } from "@/lib/tools/registry";

// The <link rel="manifest"> is set per page by <ManifestLink /> (one app per tool).
export const metadata: Metadata = {
  appleWebApp: { capable: true, title: "AP Tools", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#080d0a",
  viewportFit: "cover",
};

export default function ToolsLayout({ children }: { children: ReactNode }) {
  const tools = liveTools().map((t) => ({ slug: t.slug, name: t.name, desc: t.shortDescription }));
  return (
    <>
      {/* Marks <html data-ap-app> before paint when running as the installed app */}
      <script dangerouslySetInnerHTML={{ __html: APP_MODE_INIT }} />
      <AppShell tools={tools}>{children}</AppShell>
      <ManifestLink />
      <PwaRegister />
    </>
  );
}