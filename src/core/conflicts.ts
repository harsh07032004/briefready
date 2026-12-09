import { matchingCopy } from "./normalise";
import type { Candidate, Finding } from "./types";

function asCandidate(finding: Finding, reason: string): Candidate | null {
  if (finding.quote === null || finding.start === null || finding.end === null) return null;
  return {
    category: "decision_gap",
    quote: finding.quote,
    start: finding.start,
    end: finding.end,
    source: "rule",
    label: "Unclear",
    reason,
  };
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

const PAYMENT_METHOD_WORDS = /\b(?:stripe|paypal|razorpay|upi|phonepe|paytm|gpay|google\s+pay|apple\s+pay|cashfree|credit\s+card|debit\s+card|bank\s+transfer|cash|card\s+processor|net\s+banking)\b/i;
const AUTH_METHOD_WORDS = /\b(?:email\s+and\s+password|password|google\s+(?:login|sign[\s-]?in|auth|oauth)|apple\s+(?:login|sign[\s-]?in|id)|github\s+(?:login|sign[\s-]?in|auth)|with\s+google|with\s+apple|oauth|single\s+sign[\s-]?on|sso|magic\s+link|otp|phone\s+number\s+login|social\s+login)\b/i;

const MONEY_PATTERN = /(?:₹|[$€£]\s?)(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?:\s?[kK])?|\b(?:Rs\.?|INR|USD|EUR|GBP)\s?\d+(?:,\d{3})*(?:\.\d+)?\s?[kK]?\b/gi;
const MONEY_RANGE_PATTERN = /(?:(?:₹|[$€£]\s?)(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?:\s?[kK])?|\b(?:Rs\.?|INR|USD|EUR|GBP)\s?\d+(?:,\d{3})*(?:\.\d+)?\s?[kK]?\b)\s*(?:-|–|—|\bto\b)\s*(?:(?:₹|[$€£]\s?)(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?:\s?[kK])?|\b(?:Rs\.?|INR|USD|EUR|GBP)\s?\d+(?:,\d{3})*(?:\.\d+)?\s?[kK]?\b)/gi;

export function detectConflicts(maskedText: string, findings: Finding[]): Candidate[] {
  const safeText = matchingCopy(maskedText);
  const conflicts: Candidate[] = [];
  const add = (finding: Finding | undefined, reason: string) => {
    if (!finding) return;
    const candidate = asCandidate(finding, reason);
    if (candidate) conflicts.push(candidate);
  };

  const revisions = findings.find((finding) => finding.quote && /\bunlimited\s+revisions?\b/i.test(finding.quote));
  const budgetOrDeadline = findings.find((finding) =>
    (finding.category === "constraint" && finding.quote && /(?:budget|₹|[$€£]|\b(?:rs\.?|inr|usd|eur|gbp)\b)/i.test(finding.quote)) ||
    finding.category === "date",
  );
  if (revisions && budgetOrDeadline) {
    add(revisions, "Conflict: unlimited revisions with a stated budget or deadline needs a limit");
  }

  const deliverables = findings.filter((finding) => finding.category === "deliverable" && finding.label !== "Missing");
  const relativeDeadline = findings.find((finding) => finding.category === "date" && finding.label === "Unclear");
  if (relativeDeadline && deliverables.length >= 3) {
    add(relativeDeadline, "Conflict: a relative deadline with three or more deliverables needs a fixed date");
  }

  const lowBudget = findings.find((finding) => finding.quote && /\b(?:cheap|affordable|small\s+budget)\b/i.test(finding.quote));
  const appOrStore = findings.find((finding) => finding.quote && /\b(?:app|store|shop)\b/i.test(finding.quote));
  if (lowBudget && appOrStore) {
    add(lowBudget, "Conflict: a low-budget description with an app or store needs a defined scope");
  }

  const payment = findings.find((finding) =>
    finding.category === "feature" && finding.quote && /\b(?:payments?|pay(?:\s+online)?|checkout|subscription)\b/i.test(finding.quote),
  );
  if (payment && !PAYMENT_METHOD_WORDS.test(safeText)) {
    add(payment, "Conflict: a payment feature is named but no payment method is stated");
  }

  const authentication = findings.find((finding) =>
    finding.category === "feature" && finding.quote && /\b(?:sign\s*up|signup|log\s*in|login)\b/i.test(finding.quote),
  );
  if (authentication && !AUTH_METHOD_WORDS.test(safeText)) {
    add(authentication, "Conflict: sign up or login is named but no authentication method is stated");
  }

  // Collapse explicit ranges (e.g. "$2,000 - $3,000" or "$2,000 to $3,000") into one budget expression
  // so a normal range is not misreported as two conflicting budgets.
  const withoutRanges = safeText.replace(MONEY_RANGE_PATTERN, "__BUDGET_RANGE__");
  const standaloneMoney = [...withoutRanges.matchAll(MONEY_PATTERN)]
    .map((match) => match[0].replace(/\s/g, "").toLowerCase());
  const rangeCount = (withoutRanges.match(/__BUDGET_RANGE__/g) ?? []).length;
  const distinctBudgets = unique(standaloneMoney).length + rangeCount;
  if (distinctBudgets > 1 && /\b(?:budget|budget range)\b/i.test(safeText)) {
    const budgetFinding = findings.find((finding) =>
      finding.category === "constraint" && finding.quote && /(?:₹|[$€£]|\b(?:rs\.?|inr|usd|eur|gbp)\b)/i.test(finding.quote),
    );
    add(budgetFinding, "Conflict: more than one budget amount is stated");
  }

  const pageCounts = unique([...safeText.matchAll(/\b(\d+)\s*[- ]?pages?\b/gi)].map((match) => match[1]));
  if (pageCounts.length > 1) {
    const pageFinding = findings.find((finding) => finding.quote && /\b\d+\s*[- ]?pages?\b/i.test(finding.quote));
    add(pageFinding, "Conflict: different page counts are stated");
  }

  // Date conflicts are limited to multiple deadlines in one sentence; separate deliverable
  // dates (for example, a logo and supplied copy) remain separate commitments.
  const deadlineSentences = safeText.split(/(?<=[.!?;\n])\s*/).filter((sentence) => /\b(?:deadline|due|kickoff|draft|final)\b/i.test(sentence));
  for (const sentence of deadlineSentences) {
    const dates = [...sentence.matchAll(/\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?))\b/gi)];
    if (unique(dates.map((match) => match[0].toLowerCase())).length > 1) {
      const selected = findings.find((finding) => finding.category === "date" && finding.quote && sentence.includes(finding.quote.toLowerCase()));
      add(selected, "Conflict: more than one deadline date is stated");
    }
  }

  const seen = new Set<string>();
  return conflicts.filter((candidate) => {
    const key = `${candidate.start}:${candidate.end}:${candidate.reason}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
