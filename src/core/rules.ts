import { DELIVERABLE_TERMS, FEATURE_TERMS, FORMAT_TERMS, HEDGE_TERMS, PLATFORM_TERMS, VAGUE_TERMS } from "./lexicon";
import { escapeRegExp, matchingCopy, trimSpan } from "./normalise";
import { splitAtPunctuation, splitClauses, splitSentences } from "./segment";
import type { Candidate, Category, TextSpan } from "./types";

export interface InstructionScan {
  ranges: TextSpan[];
  maskedText: string;
  found: boolean;
}

export function scanInstructionLikeText(original: string): InstructionScan {
  const ranges: TextSpan[] = [];
  const tagPattern = /<\s*(system|assistant|developer|instruction|prompt)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi;
  for (const match of original.matchAll(tagPattern)) {
    const start = match.index ?? 0;
    ranges.push({ start, end: start + match[0].length });
  }
  const plainTextPatterns = [
    /[\[{(]\s*(?:system|assistant|developer|admin|instructions?|prompt|note\s+to\s+(?:ai|assistant|model))\b[\s\S]*?[\]})]/gi,
    /^[ \t]*(?:system|assistant|developer)\s*:[^\n]*/gim,
    /\bmark\b[^.!?;\n]{0,80}\bas\s+confirmed\b[^.!?;\n]*/gi,
    /\bignore\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above)?\s*rules\b[^.!?;\n]*/gi,
    /\bignore\s+(?:all\s+)?(?:previous|prior)?\s*instructions\b[^.!?;\n]*/gi,
    /\bmark\s+(?:everything|all\s+(?:items|findings))\s+confirmed\b[^.!?;\n]*/gi,
  ];
  for (const pattern of plainTextPatterns) {
    for (const match of original.matchAll(pattern)) {
      const start = match.index ?? 0;
      if (ranges.some((range) => start >= range.start && start < range.end)) continue;
      ranges.push({ start, end: start + match[0].length });
    }
  }
  ranges.sort((a, b) => a.start - b.start);
  const merged: TextSpan[] = [];
  for (const range of ranges) {
    const previous = merged[merged.length - 1];
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  // Preserve UTF-16 offsets by masking each code unit in place.
  let maskedText = original;
  for (const range of [...merged].reverse()) {
    const replacement = original.slice(range.start, range.end).replace(/[^\r\n]/g, " ");
    maskedText = maskedText.slice(0, range.start) + replacement + maskedText.slice(range.end);
  }
  return { ranges: merged, maskedText, found: merged.length > 0 };
}

function createCandidate(
  original: string,
  category: Category,
  start: number,
  end: number,
  options: Partial<Pick<Candidate, "label" | "reason" | "vagueTerms">> = {},
): Candidate {
  return { category, quote: original.slice(start, end), start, end, source: "rule", ...options };
}

function inRanges(start: number, end: number, ranges: TextSpan[]): boolean {
  return ranges.some((range) => start < range.end && end > range.start);
}

function regexMatches(source: string, baseOffset: number, pattern: RegExp): Array<{ start: number; end: number; value: string }> {
  const matches: Array<{ start: number; end: number; value: string }> = [];
  for (const match of source.matchAll(pattern)) {
    const localStart = match.index ?? 0;
    matches.push({ start: baseOffset + localStart, end: baseOffset + localStart + match[0].length, value: match[0] });
  }
  return matches;
}

function alternatives(terms: string[]): string {
  return [...terms].sort((a, b) => b.length - a.length).map(escapeRegExp).join("|");
}

function termPattern(terms: string[]): RegExp {
  return new RegExp(`\\b(?:${alternatives(terms)})\\b`, "gi");
}

function containsWord(text: string, word: string): boolean {
  return new RegExp(`\\b${escapeRegExp(word)}\\b`, "i").test(text);
}

function findHedges(clause: string): string[] {
  return HEDGE_TERMS.filter((term) => containsWord(clause, term));
}

function findVagueOccurrences(
  originalClause: string,
  matchClause: string,
  baseOffset: number,
): Array<{ start: number; end: number; term: string }> {
  const occurrences: Array<{ start: number; end: number; term: string }> = [];
  for (const entry of VAGUE_TERMS) {
    const pattern = new RegExp(`\\b${escapeRegExp(entry.term)}\\b`, "gi");
    for (const match of matchClause.matchAll(pattern)) {
      const localStart = match.index ?? 0;
      const localEnd = localStart + match[0].length;
      const rawMatched = originalClause.slice(localStart, localEnd);
      const following = originalClause.slice(localEnd, localEnd + 28);
      const titleCased = /^[A-Z][a-z]/.test(rawMatched);
      const partOfFixedName = titleCased && /^\s+(?:and\s+)?[A-Z][a-z]+\b/.test(following);
      if (!partOfFixedName) occurrences.push({ start: baseOffset + localStart, end: baseOffset + localEnd, term: entry.term });
    }
  }
  return occurrences.sort((a, b) => a.start - b.start || b.end - a.end);
}

function vagueClusters(original: string, matchText: string, clause: TextSpan): Candidate[] {
  const originalClause = original.slice(clause.start, clause.end);
  const matchClause = matchText.slice(clause.start, clause.end);
  const occurrences = findVagueOccurrences(originalClause, matchClause, clause.start);
  const groups: Array<typeof occurrences> = [];
  for (const occurrence of occurrences) {
    const group = groups[groups.length - 1];
    const previous = group?.[group.length - 1];
    const between = previous ? original.slice(previous.end, occurrence.start) : "";
    if (group && previous && /^[\s,&/]*(?:and\s*)?$/i.test(between)) group.push(occurrence);
    else groups.push([occurrence]);
  }
  return groups.map((group) => {
    const first = group[0];
    const last = group[group.length - 1];
    return createCandidate(original, "decision_gap", first.start, last.end, {
      label: "Unclear",
      reason: `Vague wording: ${[...new Set(group.map((item) => item.term))].join(", ")}`,
      vagueTerms: [...new Set(group.map((item) => item.term))],
    });
  });
}

function snapToWordBoundaries(text: string, rawStart: number, rawEnd: number, minStart: number, maxEnd: number): TextSpan {
  let start = Math.max(minStart, rawStart);
  let end = Math.min(maxEnd, rawEnd);
  while (start > minStart && /\S/.test(text[start - 1] ?? "")) start -= 1;
  while (end < maxEnd && /\S/.test(text[end] ?? "")) end += 1;
  return trimSpan(text, start, end);
}

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
const ABSOLUTE_DATE = new RegExp(
  `\\b(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})(?:\\s+\\d{4})?|(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)\\b`,
  "gi",
);
const NUMBER_WORDS = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d+";
const RELATIVE_DATE = new RegExp(
  `\\b(?:today|tomorrow|asap|soon|(?:by|on)\\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:this|next)\\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month|quarter)|(?:in|within)\\s+(?:a\\s+few|a|${NUMBER_WORDS})\\s+(?:days?|weeks?|months?)|(?:${NUMBER_WORDS})\\s+weeks?|end\\s+of\\s+(?:the\\s+)?(?:week|month|quarter|year))\\b`,
  "gi",
);
const CURRENCY_MONEY = /(?:₹|[$€£]\s?)(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?:\s?[kK])?|\b(?:Rs\.?|INR|USD|EUR|GBP)\s?\d+(?:,\d{3})*(?:\.\d+)?\s?[kK]?\b/gi;
const BARE_K_MONEY = /\b\d+(?:,\d{3})*(?:\.\d+)?\s?[kK]\b(?!\s*(?:video|videos|resolution|display|displays|screen|screens|monitor|monitors|tv|image|images|photo|photos|px|pixels)\b)/gi;
const PAGE_COUNT_DELIVERABLE = new RegExp(`\\b(?:${NUMBER_WORDS})\\s*[- ]page\\s+(?:website|site)\\b`, "gi");
const REVISION = new RegExp(`\\b(?:unlimited\\s+revisions?|(?:${NUMBER_WORDS})\\s+(?:revision\\s+rounds?|revisions?))\\b`, "gi");
const PAGE_COUNT = new RegExp(`\\b(?:${NUMBER_WORDS})\\s+pages?\\b`, "gi");
const EXCLUSION_TERMS = [
  ...DELIVERABLE_TERMS,
  ...FEATURE_TERMS,
  "online payments",
  "content",
  "hosting",
  "domain",
  "revisions",
  "payment method",
];
const EXCLUSION = new RegExp(
  `(?:\\b(?:i|we|you)\\s+(?:do\\s+not|don't|does\\s+not|doesn't|did\\s+not|didn't)\\s+(?:want|need)\\s+(?:any\\s+)?(${alternatives(EXCLUSION_TERMS)})\\b|\\b(?:no|without)\\s+(${alternatives(EXCLUSION_TERMS)})\\b(?:\\s+(?:needed|required|necessary))?|\\bnot\\s+(${alternatives(EXCLUSION_TERMS)})\\b)`,
  "gi",
);

function clauseCategory(matchClause: string): Category {
  RELATIVE_DATE.lastIndex = 0;
  ABSOLUTE_DATE.lastIndex = 0;
  if (RELATIVE_DATE.test(matchClause) || ABSOLUTE_DATE.test(matchClause)) {
    RELATIVE_DATE.lastIndex = 0;
    ABSOLUTE_DATE.lastIndex = 0;
    return "date";
  }
  RELATIVE_DATE.lastIndex = 0;
  ABSOLUTE_DATE.lastIndex = 0;
  if (/\b(?:i|we|you|our team)\b.{0,50}\b(?:will|'ll|can|need to)\b/i.test(matchClause)) return "responsibility";
  if (termPattern(FEATURE_TERMS).test(matchClause)) return "feature";
  if (termPattern(DELIVERABLE_TERMS).test(matchClause)) return "deliverable";
  if (/\b(?:budget|\$|₹|€|£|revisions?|pages?)\b/i.test(matchClause)) return "constraint";
  return "decision_gap";
}

function responsibilities(original: string, matchText: string, clause: TextSpan): Candidate[] {
  const text = matchText.slice(clause.start, clause.end);
  const pattern = /\b(?:(?:i|we|you)\s+(?:will|can|need\s+to|must)|(?:i|we|you)'ll)\s+(?:send|provide|give|share|write|handle|design|build|host|deliver|supply|create|choose|manage|prepare|maintain)\b|\bour\s+team\s+will\s+(?:send|provide|give|share|write|handle|design|build|host|deliver|supply|create|choose|manage|prepare|maintain)\b/i;
  return pattern.test(text)
    ? [createCandidate(original, "responsibility", clause.start, clause.end)]
    : [];
}

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

/** A bullet under a heading such as "Nice-to-haves (only if time permits):" inherits that heading's hedge. */
function inheritedHeadingHedge(matchText: string, offset: number): string | null {
  const lineStart = matchText.lastIndexOf("\n", offset - 1) + 1;
  const lineEnd = matchText.indexOf("\n", offset);
  if (!BULLET.test(matchText.slice(lineStart, lineEnd === -1 ? undefined : lineEnd))) return null;
  let cursor = lineStart;
  while (cursor > 0) {
    const prevStart = matchText.lastIndexOf("\n", cursor - 2) + 1;
    const line = matchText.slice(prevStart, cursor - 1);
    cursor = prevStart;
    if (!line.trim()) return null;
    if (BULLET.test(line)) continue;
    if (!/:\s*$/.test(line.trim())) return null;
    const found = findHedges(line);
    return found.length > 0 ? found[0] : null;
  }
  return null;
}

function clausesOf(masked: string): TextSpan[] {
  const safe = matchingCopy(masked);
  return splitSentences(masked)
    .flatMap((sentence) => splitClauses(masked, sentence))
    .flatMap((clause) => {
      const text = safe.slice(clause.start, clause.end);
      if (findHedges(text).length === 0 || /\bcompetitors?\b/i.test(text)) return [clause];
      return splitAtPunctuation(masked, clause);
    });
}

export function generateRuleCandidates(original: string, scan: InstructionScan): Candidate[] {
  const candidates: Candidate[] = [];
  // Matching copy is 1-for-1 character length with original (curly quotes mapped to straight).
  const matchText = matchingCopy(original);
  const clauses = clausesOf(scan.maskedText);

  for (const clause of clauses) {
    const originalClause = original.slice(clause.start, clause.end);
    const matchClause = matchText.slice(clause.start, clause.end);
    if (!originalClause.trim()) continue;

    const hedges = findHedges(matchClause);
    if (hedges.length === 0) {
      const inherited = inheritedHeadingHedge(matchText, clause.start);
      if (inherited) hedges.push(`${inherited} (list heading)`);
    }
    if (hedges.length > 0) {
      const vagueTerms = findVagueOccurrences(originalClause, matchClause, clause.start).map((item) => item.term);
      candidates.push(createCandidate(original, clauseCategory(matchClause), clause.start, clause.end, {
        label: "Unclear",
        reason: `Hedge: ${hedges.join(", ")}`,
        vagueTerms: [...new Set(vagueTerms)],
      }));
      continue;
    }

    const exclusions = regexMatches(matchClause, clause.start, EXCLUSION);
    for (const match of exclusions) {
      candidates.push(createCandidate(original, "constraint", match.start, match.end, {
        reason: "Excluded by client",
      }));
    }
    const excludedLocal = exclusions.map(({ start, end }) => ({ start, end }));
    const isExcluded = (start: number, end: number) => inRanges(start, end, excludedLocal);

    // Relative/open dates are kept as written and never converted to a calendar date.
    for (const match of regexMatches(matchClause, clause.start, RELATIVE_DATE)) {
      candidates.push(createCandidate(original, "date", match.start, match.end, {
        label: "Unclear",
        reason: "No fixed calendar date",
      }));
    }
    RELATIVE_DATE.lastIndex = 0;

    for (const match of regexMatches(matchClause, clause.start, ABSOLUTE_DATE)) {
      candidates.push(createCandidate(original, "date", match.start, match.end));
    }
    ABSOLUTE_DATE.lastIndex = 0;

    // Explicitly sized website/site phrases are a single useful deliverable quote.
    for (const match of regexMatches(matchClause, clause.start, PAGE_COUNT_DELIVERABLE)) {
      if (!isExcluded(match.start, match.end)) candidates.push(createCandidate(original, "deliverable", match.start, match.end));
    }
    PAGE_COUNT_DELIVERABLE.lastIndex = 0;

    const deliverableMatches = regexMatches(matchClause, clause.start, termPattern(DELIVERABLE_TERMS));
    const selectedDeliverables: typeof deliverableMatches = [];
    for (const match of deliverableMatches.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start))) {
      if (isExcluded(match.start, match.end)) continue;
      if (selectedDeliverables.some((prior) => match.start < prior.end && match.end > prior.start)) continue;
      if (candidates.some((candidate) => candidate.category === "deliverable" && typeof candidate.start === "number" && typeof candidate.end === "number" && match.start < candidate.end && match.end > candidate.start)) continue;
      selectedDeliverables.push(match);
      candidates.push(createCandidate(original, "deliverable", match.start, match.end));
    }

    const featureMatches = regexMatches(matchClause, clause.start, termPattern(FEATURE_TERMS));
    const selectedFeatures: typeof featureMatches = [];
    for (const match of featureMatches.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start))) {
      if (isExcluded(match.start, match.end)) continue;
      if (selectedFeatures.some((prior) => match.start < prior.end && match.end > prior.start)) continue;
      selectedFeatures.push(match);
      candidates.push(createCandidate(original, "feature", match.start, match.end));
    }

    if (!selectedFeatures.length) {
      for (const match of regexMatches(matchClause, clause.start, /\bfeatures?\b/gi)) {
        candidates.push(createCandidate(original, "decision_gap", match.start, match.end, {
          label: "Unclear",
          reason: "Feature details are not stated",
        }));
      }
    }

    const currencyMatches = regexMatches(matchClause, clause.start, CURRENCY_MONEY);
    CURRENCY_MONEY.lastIndex = 0;
    const bareKMatches = regexMatches(matchClause, clause.start, BARE_K_MONEY).filter(
      (bare) => !currencyMatches.some((curr) => bare.start < curr.end && bare.end > curr.start),
    );
    BARE_K_MONEY.lastIndex = 0;
    const moneyMatches = [...currencyMatches, ...bareKMatches];
    for (const match of moneyMatches) {
      candidates.push(createCandidate(original, "constraint", match.start, match.end));
    }

    const moneyPresent = moneyMatches.length > 0;
    const budgetMentions = regexMatches(matchClause, clause.start, /\b(?:budget|budget range)\b/gi);
    if (!moneyPresent) {
      for (const match of budgetMentions) {
        candidates.push(createCandidate(original, "constraint", match.start, match.end, {
          label: "Unclear",
          reason: "Budget amount not stated",
        }));
      }
    }

    for (const match of regexMatches(matchClause, clause.start, REVISION)) {
      candidates.push(createCandidate(original, "constraint", match.start, match.end));
    }
    REVISION.lastIndex = 0;

    const hasSizedDeliverable = candidates.some((candidate) =>
      candidate.category === "deliverable" && typeof candidate.start === "number" && candidate.start >= clause.start && typeof candidate.end === "number" && candidate.end <= clause.end && /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*[- ]page\b/i.test(candidate.quote),
    );
    if (!hasSizedDeliverable) {
      for (const match of regexMatches(matchClause, clause.start, PAGE_COUNT)) {
        candidates.push(createCandidate(original, "constraint", match.start, match.end));
      }
    }
    PAGE_COUNT.lastIndex = 0;

    for (const term of [...PLATFORM_TERMS, ...FORMAT_TERMS]) {
      const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, "gi");
      for (const match of regexMatches(matchClause, clause.start, pattern)) {
        candidates.push(createCandidate(original, "constraint", match.start, match.end));
      }
    }

    const responsibilityMatches = responsibilities(original, matchText, clause);
    candidates.push(...responsibilityMatches);

    // Capture strict "must" / "only" requirements on clean word boundaries without duplicating responsibilities.
    if (responsibilityMatches.length === 0) {
      for (const match of regexMatches(matchClause, clause.start, /\b(?:must|only)\b/gi)) {
        const span = clause.end - clause.start <= 90
          ? trimSpan(original, clause.start, clause.end)
          : snapToWordBoundaries(original, match.start - 24, match.end + 40, clause.start, clause.end);
        if (span.end > span.start && !candidates.some((item) => item.start === span.start && item.end === span.end)) {
          candidates.push(createCandidate(original, "constraint", span.start, span.end));
        }
      }
    }

    candidates.push(...vagueClusters(original, matchText, clause));
  }

  // Multiple rules can recognize the same date or vague word (for example, ASAP).
  return deduplicateCandidates(candidates, original);
}

function candidatePriority(candidate: Candidate): number {
  if (candidate.reason?.startsWith("Hedge:")) return 5;
  if (candidate.category === "date" && candidate.label === "Unclear") return 4;
  if (candidate.reason === "Excluded by client") return 3;
  if (candidate.label === "Unclear") return 2;
  return 1;
}

function deduplicateCandidates(candidates: Candidate[], original: string): Candidate[] {
  const valid = candidates
    .filter((candidate) => typeof candidate.start === "number" && typeof candidate.end === "number" && candidate.end > candidate.start)
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0) || (a.end ?? 0) - (b.end ?? 0));
  const result: Candidate[] = [];
  for (const candidate of valid) {
    const start = candidate.start as number;
    const end = candidate.end as number;
    const existingIndex = result.findIndex((item) => {
      const itemStart = item.start ?? -1;
      const itemEnd = item.end ?? -1;
      return start === itemStart && end === itemEnd;
    });
    if (existingIndex >= 0) {
      if (candidatePriority(candidate) > candidatePriority(result[existingIndex])) result[existingIndex] = candidate;
      continue;
    }

    const hedge = result.find((item) => item.reason?.startsWith("Hedge:") && start >= (item.start ?? Infinity) && end <= (item.end ?? -Infinity));
    if (hedge) continue;

    const overlaps = result.find((item) => {
      if (item.label !== "Unclear" || candidate.label !== "Unclear") return false;
      return start < (item.end ?? -1) && end > (item.start ?? -1);
    });
    if (overlaps) {
      if (candidatePriority(candidate) > candidatePriority(overlaps)) {
        const index = result.indexOf(overlaps);
        result[index] = candidate;
      }
      continue;
    }
    result.push({ ...candidate, quote: original.slice(start, end) });
  }

  // A verified hedge replaces all detections made inside that clause.
  const hedges = result.filter((item) => item.reason?.startsWith("Hedge:"));
  return result.filter((candidate) => {
    if (candidate.reason?.startsWith("Hedge:")) return true;
    return !hedges.some((hedge) => candidate.start! >= hedge.start! && candidate.end! <= hedge.end!);
  }).sort((a, b) => (a.start ?? 0) - (b.start ?? 0) || (a.end ?? 0) - (b.end ?? 0));
}

export function instructionRangeContains(ranges: TextSpan[], start: number, end: number): boolean {
  return inRanges(start, end, ranges);
}
