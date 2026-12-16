export const STANDALONE_ATTR = "data-ap-standalone";
export const PREVIEW_KEY = "ap-hub-preview";

export const HUB_APP_INIT = `(function(){try{var d=document.documentElement,s=sessionStorage,q=new URLSearchParams(location.search);if(q.get("app")==="0")s.removeItem("${PREVIEW_KEY}");if(q.get("app")==="1")s.setItem("${PREVIEW_KEY}","1");var m=function(x){return matchMedia("(display-mode: "+x+")").matches};if(m("standalone")||m("window-controls-overlay")||m("minimal-ui")||navigator.standalone===true||s.getItem("${PREVIEW_KEY}")==="1")d.setAttribute("${STANDALONE_ATTR}","1")}catch(e){}})();`;

export function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const q = new URLSearchParams(location.search);
    if (q.get("app") === "0") sessionStorage.removeItem(PREVIEW_KEY);
    if (q.get("app") === "1") sessionStorage.setItem(PREVIEW_KEY, "1");
    const m = (x: string) => matchMedia(`(display-mode: ${x})`).matches;
    return (
      m("standalone") ||
      m("window-controls-overlay") ||
      m("minimal-ui") ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      sessionStorage.getItem(PREVIEW_KEY) === "1"
    );
  } catch {
    return false;
  }
}

export function subscribeStandalone(onChange: () => void) {
  const mqs = ["standalone", "window-controls-overlay", "minimal-ui"].map((m) => matchMedia(`(display-mode: ${m})`));
  mqs.forEach((q) => q.addEventListener("change", onChange));
  // "Open in app" can move an already-loaded tab into the app window
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    mqs.forEach((q) => q.removeEventListener("change", onChange));
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}