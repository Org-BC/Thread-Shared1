export const DEFAULT_BLOCKED_HOSTS = [
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "is.gd",
  "ow.ly",
  "buff.ly",
  "rebrand.ly",
  "cutt.ly",
];

export function buildBlocklist(extra: string | undefined): string[] {
  const added = (extra ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return [...DEFAULT_BLOCKED_HOSTS, ...added];
}
