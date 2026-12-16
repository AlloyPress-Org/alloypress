import type { Metadata } from "next";
import "@/components/css-style/tools.css";
import AdSenseInArticle from "@/components/ads/AdSenseInArticle";
import AppHome from "@/components/tools/hub/AppHome";
import HubWebHome from "@/components/tools/hub/HubWebHome";
import "@/components/css-style/tools-hub-web.css";

import { hubIsPublic, hubTools } from "@/lib/tools/registry";
import { buildPageMetadata } from "@/lib/seo/metadata";
import FeedbackButton from "@/components/tools/FeedbackButton";

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "Free Online Tools for Text, AI & Files",
    description: "Free word counter, case converter, AI text cleaner and more. No sign-up, and your text never leaves your device. Your privacy matters.",
    canonicalPath: "/tools",
  }),
  // Hub is unlisted until enough tools are live (see HUB_MIN_TOOLS).
};

const AD_SLOT = process.env.NEXT_PUBLIC_ADSENSE_SLOT_TOOL_2;

export default function ToolsHub() {
  const tools = hubTools();
  return (
    <>
      {/* Installed app only: native-style home. Hidden on the website (see app-home.css). */}
      <AppHome
        tools={tools.map((t) => ({
          slug: t.slug,
          name: t.name,
          desc: t.shortDescription,
          live: t.status === "live",
        }))}
      />

      {/* Website hub: same look as the app home, minus sidebar / search / bottom buttons (hidden inside the installed app) */}
      <HubWebHome
        tools={tools}
        feedback={<FeedbackButton name="AlloyPress Tools" />}
        ad={
          <aside className="tl-ad" aria-label="Advertisement">
            {AD_SLOT ? (
              <AdSenseInArticle slot={AD_SLOT} />
            ) : process.env.NODE_ENV !== "production" ? (
              <>
                <span className="tl-ad-label">Advertisement</span>
                <div className="tl-ad-box">Ad slot</div>
              </>
            ) : null}
          </aside>
        }
      />
    </>
  );
}