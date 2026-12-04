"use client";

import { BookOpen, ChevronRight, ExternalLink, FileCheck, Globe, MessageCircle, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { APP_VERSION } from "./appSettings";

const SITE = "https://alloypress.com";

type Row = { label: string; href: string; icon: LucideIcon; external?: boolean };

const EXPLORE: Row[] = [
  { label: "Visit AlloyPress Website", href: SITE, icon: Globe, external: true },
  { label: "Read Our Blog", href: `${SITE}/blogs`, icon: BookOpen, external: true },
];

const LEGAL: Row[] = [
  { label: "Privacy Policy", href: "/privacy-policy", icon: ShieldCheck },
  { label: "Terms & Conditions", href: "/terms-and-conditions", icon: FileCheck },
  { label: "Contact Support", href: "/contact-us", icon: MessageCircle },
];

function LinkRow({ row }: { row: Row }) {
  const Ic = row.icon;
  // Pages outside /tools open in the browser, so the app keeps its place.
  return (
    <a className="apx-row" href={row.href} target="_blank" rel="noopener">
      <span className="apx-row-ic"><Ic size={18} aria-hidden="true" /></span>
      <span className="apx-row-text">{row.label}</span>
      {row.external ? (
        <ExternalLink size={16} className="apx-chev" aria-hidden="true" />
      ) : (
        <ChevronRight size={18} className="apx-chev" aria-hidden="true" />
      )}
    </a>
  );
}

export default function AboutPanel() {
  return (
    <div className="apx-sheet-page apx-about">
      <div className="apx-about-hero">
        <img src="/icons/icon-192.png" alt="" width={72} height={72} className="apx-about-logo" />
        <h1>AlloyPress Tools</h1>
        <span className="apx-version">Version {APP_VERSION}</span>
        <p>Free tools. Simple experience. No sign-up required.</p>
      </div>

      <section className="apx-group">
        <h2 className="apx-group-title">About AlloyPress Tools</h2>
        <p className="apx-group-text">
          A collection of free online tools designed to make everyday tasks easier. Fast, simple and privacy-friendly tools
          that work directly on your device.
        </p>
      </section>

      <section className="apx-group">
        <h2 className="apx-group-title">Explore AlloyPress</h2>
        <div className="apx-card">
          {EXPLORE.map((r) => <LinkRow key={r.label} row={r} />)}
        </div>
      </section>

      <section className="apx-group">
        <h2 className="apx-group-title">Legal &amp; Support</h2>
        <div className="apx-card">
          {LEGAL.map((r) => <LinkRow key={r.label} row={r} />)}
        </div>
      </section>

      <footer className="apx-about-foot">
        <p className="apx-made">Made with care by AlloyPress</p>
        <p>© {new Date().getFullYear()} AlloyPress. All rights reserved.</p>
      </footer>
    </div>
  );
}