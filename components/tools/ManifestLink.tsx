"use client";

import { useEffect } from "react";

import { TOOLS_MANIFEST } from "@/components/tools/pwaManifest";

export default function ManifestLink() {
  useEffect(() => {
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="manifest"]'));
    let kept = false;
    for (const el of links) {
      if (!kept && el.getAttribute("href") === TOOLS_MANIFEST) kept = true;
      else el.remove();
    }
    if (!kept) {
      const link = document.createElement("link");
      link.rel = "manifest";
      link.href = TOOLS_MANIFEST;
      document.head.appendChild(link);
    }
  }, []);

  return null;
}