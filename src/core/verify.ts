import { normaliseOriginal } from "./normalise";
import type { Candidate, VerifiedCandidate } from "./types";

function quoteGlyph(value: string): string {
  return value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}

function collapseWhitespace(value: string): string {
  return quoteGlyph(value).replace(/\s+/g, " ").trim();
}

function normalizedWithMap(original: string): { text: string; starts: number[]; ends: number[] } {
  let text = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let inWhitespace = false;
  for (let index = 0; index < original.length; index += 1) {
    const char = quoteGlyph(original[index]);
    if (/\s/.test(char)) {
      if (!inWhitespace) {
        text += " ";
        starts.push(index);
        ends.push(index + 1);
      } else {
        ends[ends.length - 1] = index + 1;
      }
      inWhitespace = true;
    } else {
      text += char;
      starts.push(index);
      ends.push(index + 1);
      inWhitespace = false;
    }
  }
  const leading = text.match(/^\s*/)?.[0].length ?? 0;
  const trailing = text.match(/\s*$/)?.[0].length ?? 0;
  const stop = text.length - trailing;
  return { text: text.slice(leading, stop), starts: starts.slice(leading, stop), ends: ends.slice(leading, stop) };
}

export function verifyCandidate(originalInput: string, candidate: Candidate): VerifiedCandidate | null {
  const original = normaliseOriginal(originalInput);
  if (typeof candidate.quote !== "string" || candidate.quote.length === 0) return null;

  const givenStart = candidate.start;
  const givenEnd = candidate.end;
  if (
    typeof givenStart === "number" &&
    typeof givenEnd === "number" &&
    givenStart >= 0 &&
    givenEnd > givenStart &&
    original.slice(givenStart, givenEnd) === candidate.quote
  ) {
    return { ...candidate, quote: original.slice(givenStart, givenEnd), start: givenStart, end: givenEnd };
  }

  const exactIndex = original.indexOf(candidate.quote);
  if (exactIndex >= 0) {
    return {
      ...candidate,
      quote: original.slice(exactIndex, exactIndex + candidate.quote.length),
      start: exactIndex,
      end: exactIndex + candidate.quote.length,
    };
  }

  const normalized = normalizedWithMap(original);
  const wanted = collapseWhitespace(candidate.quote);
  if (!wanted) return null;
  const normalizedIndex = normalized.text.indexOf(wanted);
  if (normalizedIndex < 0) return null;

  const start = normalized.starts[normalizedIndex];
  const endIndex = normalizedIndex + wanted.length - 1;
  const end = normalized.ends[endIndex];
  if (start === undefined || end === undefined || end <= start) return null;
  const quote = original.slice(start, end);
  if (collapseWhitespace(quote) !== wanted) return null;
  return { ...candidate, quote, start, end };
}
