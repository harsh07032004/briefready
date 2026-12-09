import { compileBrief, compileChecklist, compileQuestions } from "./compile";
import { detectConflicts } from "./conflicts";
import { findingFromMissing, labelCandidate, isConfirmableQuote } from "./label";
import { matchingCopy, normaliseOriginal, trimSpan } from "./normalise";
import { generateRuleCandidates, instructionRangeContains, scanInstructionLikeText } from "./rules";
import { splitClauses, splitSentences } from "./segment";
import { verifyCandidate } from "./verify";
import { VAGUE_TERMS } from "./lexicon";
import type { Candidate, Finding, Result, TextSpan } from "./types";

interface MissingTopic {
  name: string;
  covered: boolean;
}

function hasFinding(findings: Finding[], predicate: (finding: Finding) => boolean): boolean {
  return findings.some((finding) => finding.label !== "Missing" && predicate(finding));
}

function missingTopics(maskedText: string, findings: Finding[]): string[] {
  const safeText = matchingCopy(maskedText);
  const deliverables = findings.filter((finding) => finding.category === "deliverable" && finding.label !== "Missing");
  const feature = findings.some((finding) =>
    (finding.category === "feature" || (finding.category === "decision_gap" && /\bfeatures?\b/i.test(finding.quote ?? ""))) && finding.label !== "Missing"
  );
  const anyDate = findings.some((finding) => finding.category === "date" && finding.label !== "Missing");
  const budget = hasFinding(findings, (finding) =>
    (finding.category === "constraint" && /budget|₹|[$€£]|\b(?:rs\.?|inr|usd|eur|gbp)\b|cheap|affordable/i.test(`${finding.quote ?? ""} ${finding.reason}`)) ||
    finding.vagueTerms.some((term) => VAGUE_TERMS.find((entry) => entry.term === term)?.topic === "budget")
  );
  const contentOwner = hasFinding(findings, (finding) => finding.category === "responsibility" && /text|image|content|copy/i.test(finding.quote ?? "")) || /\b(?:content|copy|text|images?)\s+(?:provided|supplied)\s+by\s+(?:client|you|us|me)\b/i.test(safeText);
  const styleReference = hasFinding(findings, (finding) => finding.category === "decision_gap" && (
    finding.vagueTerms.some((term) => VAGUE_TERMS.find((entry) => entry.term === term)?.topic === "style") ||
    /style|visual|design/i.test(finding.quote ?? "")
  ));
  const hosting = /\b(?:hosting|host|domain)\b/i.test(safeText) || hasFinding(findings, (finding) => finding.category === "responsibility" && /\bhost\b/i.test(finding.quote ?? ""));
  const appPresent = deliverables.some((finding) => finding.quote && /\bapp\b/i.test(finding.quote));
  const sitePresent = deliverables.some((finding) => finding.quote && /\b(?:website|site|app)\b/i.test(finding.quote));
  const platform = /\b(?:ios|android|wordpress|shopify|react)\b/i.test(safeText);
  const revision = /\b(?:revision|revisions|rounds?)\b/i.test(safeText);
  const done = /\b(?:definition of done|done means|finished|acceptance criteria|sign[- ]off)\b/i.test(safeText);
  const paymentTerms = /\b(?:payment\s+(?:terms|schedule)|upfront|deposit|milestone|milestones|net\s+\d+|on\s+delivery|advance\s+payment|retainer|split\s+payment|50\/50|invoice)\b/i.test(safeText);
  const pageCount = deliverables.some((finding) => finding.quote && /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*[- ]page\b/i.test(finding.quote)) ||
    /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+pages?\b/i.test(safeText) ||
    /\b(?:a few|several|some)\b.{0,24}\bpages?\b/i.test(safeText);

  const topics: MissingTopic[] = [
    { name: "page count / scope size", covered: pageCount },
    { name: "key features", covered: feature },
    { name: "deadline (absolute date)", covered: anyDate },
    { name: "budget", covered: budget },
    { name: "content provider (text and images)", covered: contentOwner },
    { name: "design reference", covered: styleReference || /\b(?:design reference|visual reference|style guide|brand guidelines)\b/i.test(safeText) },
    { name: "hosting/domain", covered: !sitePresent || hosting },
    { name: "platform", covered: !appPresent || platform },
    { name: "revision limit", covered: revision },
    { name: "definition of done", covered: done },
    { name: "payment terms", covered: paymentTerms },
  ];
  return topics.filter((topic) => !topic.covered).map((topic) => topic.name);
}

const STOP_FRAGMENT = /^(?:and|or|but|with|for|the|a|an|is|are|be|to|of|in|on|by|at|it|we|i|you|our|my|your|that|this|please|also|just|only|then|need|want|should|have|has|will|can|make|build|create|include|included|needed|required)$/i;

function isMeaningfulResidual(text: string): boolean {
  const cleaned = text.replace(/^[\s,.:;—–-]+|[\s,.:;—–-]+$/g, "").trim();
  if (cleaned.length < 18) return false;
  const words = cleaned.split(/\s+/).filter((word) => /[a-z0-9]/i.test(word));
  if (words.length < 4) return false;
  const contentWords = words.filter((word) => !STOP_FRAGMENT.test(word.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, "")));
  return contentWords.length >= 3;
}

function unclassifiedSegments(original: string, masked: string, ranges: TextSpan[], findings: Finding[]): string[] {
  const segments = splitSentences(masked).flatMap((sentence) => splitClauses(masked, sentence));
  const output: string[] = [];
  const pushUnique = (value: string) => {
    const cleaned = value.replace(/^[\s,.:;—–-]+|[\s,.:;—–-]+$/g, "").trim();
    if (cleaned && !output.includes(cleaned)) output.push(cleaned);
  };

  for (const segment of segments) {
    const trimmed = trimSpan(original, segment.start, segment.end);
    if (trimmed.end <= trimmed.start || instructionRangeContains(ranges, trimmed.start, trimmed.end)) continue;

    const overlapping = findings
      .filter((finding): finding is Finding & { start: number; end: number } =>
        finding.quote !== null && finding.start !== null && finding.end !== null &&
        finding.start < trimmed.end && finding.end > trimmed.start,
      )
      .map((finding) => ({
        start: Math.max(trimmed.start, finding.start),
        end: Math.min(trimmed.end, finding.end),
      }))
      .sort((a, b) => a.start - b.start || a.end - b.end);

    if (overlapping.length === 0) {
      pushUnique(original.slice(trimmed.start, trimmed.end));
      continue;
    }

    // Merge covered intervals inside this clause and inspect meaningful uncovered residuals.
    const merged: TextSpan[] = [];
    for (const span of overlapping) {
      const prev = merged[merged.length - 1];
      if (prev && span.start <= prev.end) prev.end = Math.max(prev.end, span.end);
      else merged.push({ ...span });
    }

    let cursor = trimmed.start;
    for (const span of merged) {
      if (span.start > cursor) {
        const gap = original.slice(cursor, span.start);
        if (isMeaningfulResidual(gap)) pushUnique(gap);
      }
      cursor = Math.max(cursor, span.end);
    }
    if (cursor < trimmed.end) {
      const tail = original.slice(cursor, trimmed.end);
      if (isMeaningfulResidual(tail)) pushUnique(tail);
    }
  }
  return output;
}

function assertResultInvariants(original: string, findings: Finding[]): void {
  for (const finding of findings) {
    if (finding.label !== "Confirmed") continue;
    if (finding.quote === null || finding.start === null || finding.end === null) {
      throw new Error(`Confirmed finding ${finding.id} has no verified quote`);
    }
    if (original.slice(finding.start, finding.end) !== finding.quote) {
      throw new Error(`Confirmed finding ${finding.id} does not match the original text`);
    }
    if (!isConfirmableQuote(finding.quote)) {
      throw new Error(`Confirmed finding ${finding.id} contains vague or hedge wording`);
    }
  }
}

export function analyse(text: string, extra: Candidate[] = []): Result {
  const original = normaliseOriginal(text);
  const instructionScan = scanInstructionLikeText(original);
  const ruleCandidates = generateRuleCandidates(original, instructionScan);
  const allCandidates = [...ruleCandidates, ...extra];
  const accepted: Finding[] = [];
  const dropped: Candidate[] = [];

  allCandidates.forEach((candidate, index) => {
    const verified = verifyCandidate(original, candidate);
    if (!verified || instructionRangeContains(instructionScan.ranges, verified.start, verified.end)) {
      dropped.push(candidate);
      return;
    }
    accepted.push(labelCandidate(verified, index));
  });

  // Same evidence can be proposed by rules and an optional extractor. Keep one finding,
  // preferring a user override, then rule-based evidence over an AI duplicate.
  const deduplicated = new Map<string, Finding>();
  for (const finding of accepted) {
    const key = `${finding.category}:${finding.start}:${finding.end}`;
    const existing = deduplicated.get(key);
    const rank = (item: Finding) => item.source === "user" ? 3 : item.source === "rule" ? 2 : 1;
    if (!existing || rank(finding) > rank(existing)) deduplicated.set(key, finding);
  }
  let findings = [...deduplicated.values()].sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity) || (a.end ?? Infinity) - (b.end ?? Infinity));

  const conflictCandidates = detectConflicts(instructionScan.maskedText, findings);
  for (const candidate of conflictCandidates) {
    const verified = verifyCandidate(original, candidate);
    if (verified) findings.push(labelCandidate(verified, findings.length));
  }

  const missing = missingTopics(instructionScan.maskedText, findings);
  for (const [index, topic] of missing.entries()) findings.push(findingFromMissing(topic, index));
  findings.sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity) || (a.end ?? Infinity) - (b.end ?? Infinity) || a.label.localeCompare(b.label));

  assertResultInvariants(original, findings);
  const questions = compileQuestions(findings);
  const checklist = compileChecklist(findings);
  const brief = { markdown: compileBrief(findings) };
  const unclassified = unclassifiedSegments(original, instructionScan.maskedText, instructionScan.ranges, findings);

  return { original, findings, dropped, unclassified, questions, brief, checklist };
}
