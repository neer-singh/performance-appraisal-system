/** How anchors are stored: one string, "1: …; 3: …; 5: …". */
export const ANCHOR_FORMAT = /^1: ?(.*?); 3: ?(.*?); 5: ?(.*)$/s;

/** True when there is text for every level, or the value is older free text. */
export function hasAllAnchors(value: string) {
  const match = ANCHOR_FORMAT.exec(value);
  return match ? match.slice(1).every((part) => part.trim()) : value.trim().length > 0;
}
