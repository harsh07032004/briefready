import { HEDGE_TERMS, VAGUE_TERMS } from "./lexicon";
import type { Candidate, Finding, Label, VerifiedCandidate } from "./types";

function containsTerm(text: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}

export function vagueTermsIn(text: string): string[] {
  return VAGUE_TERMS.filter(({ term }) => containsTerm(text, term)).map(({ term }) => term);
}

export function hedgeTermsIn(text: string): string[] {
  return HEDGE_TERMS.filter((term) => containsTerm(text, term));
}

export function isConfirmableQuote(text: string): boolean {
  return vagueTermsIn(text).length === 0 && hedgeTermsIn(text).length === 0;
}

export function labelCandidate(candidate: VerifiedCandidate, index: number): Finding {
  const quoteVagueTerms = vagueTermsIn(candidate.quote);
  const hedges = hedgeTermsIn(candidate.quote);
  let label: Label = candidate.label ?? "Confirmed";
  let reason = candidate.reason ?? "Explicitly stated by client";

  if (label === "Confirmed" && (quoteVagueTerms.length > 0 || hedges.length > 0)) {
    label = "Unclear";
    reason = quoteVagueTerms.length > 0
      ? `Vague wording: ${quoteVagueTerms.join(", ")}`
      : `Hedge: ${hedges.join(", ")}`;
  }
  if (candidate.label === "Unclear") label = "Unclear";
  if (candidate.label === "Missing") label = "Missing";

  const source = candidate.source ?? "rule";
  return {
    id: `${source}-${candidate.category}-${candidate.start}-${candidate.end}-${index}`,
    category: candidate.category,
    label,
    quote: candidate.quote,
    start: candidate.start,
    end: candidate.end,
    vagueTerms: [...new Set([...(candidate.vagueTerms ?? []), ...quoteVagueTerms])],
    reason,
    source,
  };
}

export function findingFromMissing(topic: string, index: number): Finding {
  return {
    id: `missing-${topic.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${index}`,
    category: "decision_gap",
    label: "Missing",
    quote: null,
    start: null,
    end: null,
    vagueTerms: [],
    reason: `Missing: ${topic}`,
    source: "rule",
  };
}

export function userRelabel(finding: Finding, label: Label): Finding {
  if (label === "Confirmed") {
    if (finding.quote === null || finding.start === null || finding.end === null) return finding;
    if (!isConfirmableQuote(finding.quote)) return { ...finding, label: "Unclear" };
  }
  if (label === "Missing" && finding.quote !== null) {
    return { ...finding, label: "Unclear", reason: "The source wording still needs clarification" };
  }
  if (label !== "Missing" && finding.quote === null) return finding;
  return { ...finding, label };
}

export function candidateForUserLabel(finding: Finding, label: Label): Candidate | null {
  if (!finding.quote || finding.start === null || finding.end === null) return null;
  return {
    category: finding.category,
    quote: finding.quote,
    start: finding.start,
    end: finding.end,
    source: "user",
    label,
    reason: label === "Confirmed" ? "Confirmed by user after review" : finding.reason,
    vagueTerms: finding.vagueTerms,
  };
}
