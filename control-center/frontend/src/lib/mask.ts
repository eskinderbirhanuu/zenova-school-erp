export function maskLicenseKey(key?: string | null): string {
  if (!key) return "—";
  if (key.includes("…") || key.includes("...")) return key;
  if (key.length <= 10) return "…";
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}
