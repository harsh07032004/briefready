/** Normalize only Windows line endings. Offsets in every result refer to this string. */
export function normaliseOriginal(input: string): string {
  return input.replace(/\r\n/g, "\n");
}

/** Matching copy: quote glyph changes are one-for-one, so ordinary offsets remain usable. */
export function matchingCopy(original: string): string {
  return original
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"');
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function trimSpan(text: string, start: number, end: number): { start: number; end: number } {
  while (start < end && /\s/.test(text[start] ?? "")) start += 1;
  while (end > start && /\s/.test(text[end - 1] ?? "")) end -= 1;
  return { start, end };
}
