import { trimSpan } from "./normalise";
import type { TextSpan } from "./types";

const ABBREVIATION_END = /(?:^|\s)(?:e\.g|i\.e|etc)\.$/i;

export function splitSentences(text: string): TextSpan[] {
  const spans: TextSpan[] = [];
  let start = 0;

  const add = (end: number) => {
    const span = trimSpan(text, start, end);
    if (span.end > span.start) spans.push(span);
    start = end + 1;
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === "\n" || char === ";" || char === "!" || char === "?") {
      add(i);
      continue;
    }
    if (char !== ".") continue;
    if (/\d/.test(text[i - 1] ?? "") && /\d/.test(text[i + 1] ?? "")) continue;
    const firstAbbreviationDot = text.slice(i - 1, i + 3).toLowerCase();
    const secondAbbreviationDot = text.slice(i - 3, i + 1).toLowerCase();
    if (firstAbbreviationDot === "e.g." || firstAbbreviationDot === "i.e." || secondAbbreviationDot === "e.g." || secondAbbreviationDot === "i.e.") continue;
    const lookback = text.slice(Math.max(start, i - 6), i + 1);
    if (ABBREVIATION_END.test(lookback)) continue;
    add(i);
  }

  const tail = trimSpan(text, start, text.length);
  if (tail.end > tail.start) spans.push(tail);
  return spans;
}

/** Split on clause-level "but" and hedged alternatives while retaining source offsets. */
export function splitClauses(text: string, sentence: TextSpan): TextSpan[] {
  const source = text.slice(sentence.start, sentence.end);
  const boundaries: Array<{ start: number; end: number }> = [];
  const splitter = /\bbut\b|\band\s+(?=(?:maybe|might|possibly|perhaps|probably|could|would\s+be\s+nice|if\s+possible)\b)/gi;
  for (const match of source.matchAll(splitter)) {
    const start = sentence.start + (match.index ?? 0);
    boundaries.push({ start, end: start + match[0].length });
  }

  const clauses: TextSpan[] = [];
  let cursor = sentence.start;
  for (const boundary of boundaries) {
    const span = trimSpan(text, cursor, boundary.start);
    if (span.end > span.start) clauses.push(span);
    cursor = boundary.end;
  }
  const tail = trimSpan(text, cursor, sentence.end);
  if (tail.end > tail.start) clauses.push(tail);
  return clauses.length > 0 ? clauses : [sentence];
}

/** Split one clause at commas (not inside numbers) and spaced dashes. Used only for clauses that carry a hedge. */
export function splitAtPunctuation(text: string, clause: TextSpan): TextSpan[] {
  const source = text.slice(clause.start, clause.end);
  const parts: TextSpan[] = [];
  let cursor = clause.start;
  for (const match of source.matchAll(/(?<!\d),(?!\d)|\s[—–-]\s/g)) {
    const at = clause.start + (match.index ?? 0);
    const span = trimSpan(text, cursor, at);
    if (span.end > span.start) parts.push(span);
    cursor = at + match[0].length;
  }
  const tail = trimSpan(text, cursor, clause.end);
  if (tail.end > tail.start) parts.push(tail);
  return parts.length > 0 ? parts : [clause];
}
