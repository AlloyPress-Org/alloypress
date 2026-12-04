/** Which manifest belongs to which page. Shared by ManifestLink and the install hook. */
export function manifestPathFor(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "tools") return null;
  return parts[1] ? `/manifests/tools/${parts[1]}.webmanifest` : "/tools.webmanifest";
}