// Generates one PWA manifest per LIVE tool in lib/tools/registry.ts.
// Output: public/manifests/tools/<slug>.webmanifest
// Run:  node scripts/generate-tool-manifests.mjs   (re-run when a tool goes live)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const src = readFileSync("lib/tools/registry.ts", "utf8");
const re = /slug:\s*"([^"]+)",\s*name:\s*"([^"]+)",\s*shortDescription:\s*"([^"]+)"[\s\S]*?status:\s*"(\w+)"/g;

mkdirSync("public/manifests/tools", { recursive: true });
let count = 0;
for (const m of src.matchAll(re)) {
  const [, slug, name, description, status] = m;
  if (status !== "live") continue;
  const manifest = {
    id: `/tools/${slug}`,
    name,
    short_name: name.length > 12 ? name.replace(/^AI /, "") : name, // label under the home-screen icon
    description,
    start_url: `/tools/${slug}?source=pwa`,
    scope: `/tools/${slug}`,
    display: "standalone",
    background_color: "#080d0a",
    theme_color: "#080d0a",
    categories: ["productivity", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  writeFileSync(`public/manifests/tools/${slug}.webmanifest`, JSON.stringify(manifest, null, 2) + "\n");
  count++;
}
console.log(`Wrote ${count} tool manifests`);