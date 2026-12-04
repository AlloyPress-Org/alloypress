"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import "@/components/css-style/install-prompt.css";
import { usePwaInstall } from "@/components/tools/usePwaInstall";

/**
 * Navbar button "Add shortcut" (only on /tools and tool pages).
 * Rendered hidden on the server and until the browser says the app can be installed,
 * so already-installed users never see it, and nothing flashes on load.
 */
export default function AddShortcutButton({ variant = "full" }: { variant?: "full" | "icon" }) {
  const pathname = usePathname() || "";
  const onTools = pathname === "/tools" || pathname.startsWith("/tools/");
  const { show, ios, install } = usePwaInstall();
  const [help, setHelp] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!help) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setHelp(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setHelp(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [help]);

  const [prevPath, setPrevPath] = useState(pathname);
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setHelp(false);
  }

  if (!onTools) return null;

  async function onClick() {
    const result = await install();
    if (result === "manual") setHelp((v) => !v);
  }

  return (
    <div className={`ap-sc ap-sc--${variant}`} data-show={show ? "true" : "false"} ref={box}>
      <button
        type="button"
        className={variant === "icon" ? "header-icon-button ap-sc-btn" : "ap-sc-btn"}
        onClick={onClick}
        aria-label="Add shortcut"
        title="Add shortcut"
        aria-expanded={help}
        tabIndex={show ? 0 : -1}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12m0 0l-4.5-4.5M12 15l4.5-4.5M4 20h16" />
        </svg>
        {variant === "full" && <span className="ap-sc-label">Add shortcut</span>}
      </button>

      {help && show && (
        <div className="ap-sc-pop" role="dialog" aria-label="Add shortcut">
          {ios ? (
            <p>
              In Safari, tap the <strong>Share</strong> button, then <strong>Add to Home Screen</strong>.
            </p>
          ) : (
            <p>
              Use the install icon in the address bar, or open the browser menu and choose{" "}
              <strong>Install app</strong>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}