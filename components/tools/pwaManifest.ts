export const TOOLS_MANIFEST = "/tools.webmanifest";

export function manifestPathFor(pathname: string): string | null {
  return pathname.split("/").filter(Boolean)[0] === "tools" ? TOOLS_MANIFEST : null;
}