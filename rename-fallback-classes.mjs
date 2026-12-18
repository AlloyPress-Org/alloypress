// Run from the frontend project root (the folder with package.json, /app and /components):
//   node rename-fallback-classes.mjs
// Renames the fallback-ad CSS classes that ad blockers hide (.ad-card, .ad-unit, .ad-fallback)
// to neutral names. Only class names change. Safe to run twice.
import fs from "node:fs";

const FILES = [
  "components/ads/AdSenseSidebar.tsx",
  "components/ads/AdSenseSidebar.css",
  "components/blogs/BlogPostView.css",
  "components/css-style/tools.css",
  "components/tools/ToolPage.tsx",
];

// [old, new, only these files (omit = all FILES)]
const W = (name) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`, "g");
const RULES = [
  [W("ad-fallback-wrap"), "ap-promo-wrap"],
  [W("ad-fallback-group"), "ap-promo-group"],
  [W("ad-fallback-bar"), "ap-promo-bar"],
  [W("ad-fallback"), "ap-promo-link"],
  [W("ad--blog-sidebar"), "ap-promo--blog"],
  [W("ad--tool"), "ap-promo--tool"],
  [W("ad-card"), "ap-promo"],
  // .ad-unit only in the sidebar fallback component (the in-article ad is not touched)
  [W("ad-unit"), "ap-promo-unit", ["components/ads/AdSenseSidebar.tsx", "components/ads/AdSenseSidebar.css"]],
];

const missing = FILES.filter((f) => !fs.existsSync(f));
if (missing.length) {
  console.error("Missing files (run this from the frontend project root):\n  " + missing.join("\n  "));
  process.exit(1);
}

let changed = 0;
for (const file of FILES) {
  const before = fs.readFileSync(file, "utf8"); // line endings (CRLF/LF) are kept as they are
  let after = before;
  for (const [re, to, only] of RULES) {
    if (only && !only.includes(file)) continue;
    after = after.replace(re, to);
  }
  if (after !== before) {
    fs.writeFileSync(file, after);
    changed++;
    console.log("updated  " + file);
  } else {
    console.log("no change " + file);
  }
}

// Leftover check
const OLD = /(?<![\w-])(ad-card|ad-fallback[\w-]*|ad--blog-sidebar|ad--tool)(?![\w-])/;
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(p) : /\.(tsx?|css)$/.test(e.name) ? [p] : [];
  });
const left = ["components", "app", "lib"]
  .filter(fs.existsSync)
  .flatMap(walk)
  .filter((f) => OLD.test(fs.readFileSync(f, "utf8")));

console.log(`\nDone. ${changed} file(s) updated.`);
console.log(left.length ? "Leftovers found in:\n  " + left.join("\n  ") : "Leftovers: none");