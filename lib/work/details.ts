export type DetailPart = { type: "text"; text: string } | { type: "link"; text: string };

const urlPattern = /https?:\/\/[^\s<>"']+/gi;

export function detailParts(details: string): DetailPart[] {
  const parts: DetailPart[] = [];
  let cursor = 0;

  for (const match of details.matchAll(urlPattern)) {
    const start = match.index ?? 0;
    if (start < cursor) continue;
    let value = match[0];
    let end = start + value.length;
    const trimmed = value.replace(/[.,);:!?]+$/u, "");
    if (trimmed !== value && isHttpUrl(trimmed)) {
      value = trimmed;
      end = start + value.length;
    }
    if (!isHttpUrl(value)) continue;
    if (start > cursor) parts.push({ type: "text", text: details.slice(cursor, start) });
    parts.push({ type: "link", text: value });
    cursor = end;
  }

  if (cursor < details.length) parts.push({ type: "text", text: details.slice(cursor) });
  if (parts.length === 0) parts.push({ type: "text", text: details });
  return parts;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
