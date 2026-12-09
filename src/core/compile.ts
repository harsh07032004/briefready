import { VAGUE_TERMS } from "./lexicon";
import type { ChecklistItem, Finding, Question } from "./types";

const SECTION_ORDER: Array<{ heading: string; category: Finding["category"] }> = [
  { heading: "Deliverables", category: "deliverable" },
  { heading: "Features", category: "feature" },
  { heading: "Constraints and exclusions", category: "constraint" },
  { heading: "Dates", category: "date" },
  { heading: "Responsibilities", category: "responsibility" },
];

function confirmedQuote(finding: Finding): finding is Finding & { quote: string } {
  return finding.label === "Confirmed" && finding.quote !== null && finding.start !== null && finding.end !== null;
}

export function compileBrief(findings: Finding[]): string {
  const sections = SECTION_ORDER.map(({ heading, category }) => {
    const entries = findings.filter((finding) => finding.category === category && confirmedQuote(finding));
    const lines = entries.length > 0 ? entries.map((finding) => `- ${finding.quote}`) : ["To be confirmed"];
    return `## ${heading}\n${lines.join("\n")}`;
  });

  const openItems = findings.filter((finding) => finding.label === "Unclear" || finding.label === "Missing");
  const openLines = openItems.length > 0
    ? openItems.map((finding) => {
        if (finding.label === "Missing") return `- Missing: ${missingTopic(finding)}`;
        const quoted = finding.quote ? ` “${finding.quote}”` : "";
        return `- Unclear:${quoted} — ${finding.reason}`;
      })
    : ["No open items identified; review the draft before sending."];

  return ["# Draft - review before sending", ...sections, `## Open items\n${openLines.join("\n")}`].join("\n\n");
}

export function missingTopic(finding: Finding): string {
  return finding.reason.replace(/^Missing:\s*/i, "");
}

function topicFor(finding: Finding): string {
  const quote = finding.quote ?? "";
  const reason = finding.reason.toLowerCase();
  if (finding.label === "Missing") return missingTopic(finding).toLowerCase();
  if (reason.startsWith("conflict:")) {
    if (/unlimited revisions/.test(reason)) return "revision limit and timeline";
    if (/relative deadline/.test(reason)) return "deadline";
    if (/low-budget/.test(reason)) return "budget and scope";
    if (/payment method/.test(reason)) return "payment method";
    if (/authentication method/.test(reason)) return "sign-in method";
    if (/budget amount/.test(reason)) return "budget";
    if (/page counts/.test(reason)) return "page count / scope size";
    if (/deadline date/.test(reason)) return "deadline";
    return "conflict";
  }
  if (finding.category === "date") return "deadline";
  if (finding.category === "deliverable") return "scope / deliverables";
  if (finding.category === "decision_gap" && /\bfeatures?\b/i.test(quote)) return "features";
  if (finding.category === "feature") {
    return /payment|pay\s+online|checkout|subscription/i.test(quote) ? "payment feature" : "features";
  }
  if (finding.category === "responsibility") {
    return /text|image|content/i.test(quote) ? "content provider" : "responsibilities";
  }
  if (finding.category === "constraint") {
    if (/budget|₹|[$€£]|\b(?:rs\.?|inr|usd)\b/i.test(quote)) return "budget";
    if (/revision/i.test(quote)) return "revision limit";
    if (/ios|android|wordpress|shopify|react/i.test(quote)) return "platform";
    return "requirements";
  }
  if (finding.vagueTerms.length > 0) {
    const lexiconTopic = VAGUE_TERMS.find((entry) => finding.vagueTerms.includes(entry.term))?.topic;
    if (lexiconTopic === "style") return "design reference";
    if (lexiconTopic === "budget") return "budget";
    if (lexiconTopic === "deadline") return "deadline";
    if (lexiconTopic === "scope") return "scope size";
    if (lexiconTopic === "definition of done") return "definition of done";
    if (lexiconTopic === "features") return "features";
    if (lexiconTopic) return lexiconTopic;
  }
  if (/style|modern|simple|clean|beautiful|nice|elegant|sleek|professional/i.test(`${quote} ${reason}`)) return "design reference";
  if (/deadline|asap|soon|quick|fast/i.test(`${quote} ${reason}`)) return "deadline";
  if (/budget|cheap|affordable/i.test(`${quote} ${reason}`)) return "budget";
  if (/scope|several|some|few/i.test(`${quote} ${reason}`)) return "scope size";
  return "requirements";
}

function priorityFor(topic: string): 1 | 2 | 3 {
  if (/deadline|scope|page count|budget|conflict/i.test(topic)) return 1;
  if (/feature|content|responsibilit|platform|definition|payment feature|sign-in/i.test(topic)) return 2;
  return 3;
}

function questionFor(finding: Finding, topic: string): string {
  const reason = finding.reason.toLowerCase();
  if (reason.startsWith("conflict:")) {
    if (/unlimited revisions/.test(reason)) return "What revision limit should apply alongside the stated budget or deadline?";
    if (/relative deadline/.test(reason)) return "You have three or more deliverables and a relative deadline. What fixed date should the work meet?";
    if (/low-budget/.test(reason)) return "What budget range and essential scope should apply to this app or store?";
    if (/payment method/.test(reason)) return "Which payment provider or payment method should the product support?";
    if (/authentication method/.test(reason)) return "How should people sign up or log in: email and password, a provider, or another method?";
    if (/budget amount/.test(reason)) return "Which of the stated budget amounts should the brief use?";
    if (/page counts/.test(reason)) return "Which page count is correct?";
    if (/deadline date/.test(reason)) return "Which deadline date should the brief use?";
  }
  if (finding.category === "date") {
    return `You wrote “${finding.quote}”. What is the actual calendar date you need this by?`;
  }
  if (finding.label === "Missing") {
    const topicLower = topic.toLowerCase();
    if (/page count|scope/.test(topicLower)) return "Which pages or deliverables are in scope, and how many are there?";
    if (/key features/.test(topicLower)) return "Which key features must the first version include?";
    if (/deadline/.test(topicLower)) return "What calendar date is the deadline?";
    if (/budget/.test(topicLower)) return "What budget range should the brief use?";
    if (/content provider/.test(topicLower)) return "Who will provide the text and images?";
    if (/design reference/.test(topicLower)) return "Can you share a design reference or example to guide the visual direction?";
    if (/hosting/.test(topicLower)) return "Who will provide the hosting and domain?";
    if (/platform/.test(topicLower)) return "Which platform should the app target?";
    if (/revision/.test(topicLower)) return "How many revision rounds are included?";
    if (/definition of done/.test(topicLower)) return "What specific outcome will count as done?";
    if (/payment terms/.test(topicLower)) return "What payment schedule or terms should apply?";
    return `What should be confirmed for ${topic}?`;
  }

  const quotePrefix = finding.quote ? `You wrote “${finding.quote}”. ` : "";
  if (topic === "design reference") return `${quotePrefix}Can you share a visual reference for the style?`;
  if (topic === "payment feature") return `${quotePrefix}Is payment required? If so, which payment method should it support?`;
  if (topic === "features") return `${quotePrefix}Which exact features are required?`;
  if (topic === "content provider") return `${quotePrefix}Who will provide the text and images?`;
  if (topic === "budget") return `${quotePrefix}What budget range should the brief use?`;
  if (topic === "deadline") return `${quotePrefix}What calendar date do you need this by?`;
  if (topic === "revision limit") return `${quotePrefix}How many revision rounds are included?`;
  if (topic === "platform") return `${quotePrefix}Which platform should the app target?`;
  if (topic === "responsibilities") return `${quotePrefix}Who will own this responsibility, and what should they deliver?`;
  const lexiconQuestion = VAGUE_TERMS.find((entry) => finding.vagueTerms.includes(entry.term))?.question;
  if (lexiconQuestion) return `${quotePrefix}${lexiconQuestion}`;
  return `${quotePrefix}Can you clarify the specific requirement for ${topic}?`;
}

export function compileQuestions(findings: Finding[]): Question[] {
  const grouped = new Map<string, Question>();
  for (const finding of findings) {
    if (finding.label !== "Unclear" && finding.label !== "Missing") continue;
    const topic = topicFor(finding);
    const key = topic.toLowerCase();
    const priority = finding.reason.toLowerCase().startsWith("conflict:") ? 1 : priorityFor(topic);
    const existing = grouped.get(key);
    if (existing) {
      if (!existing.findingIds.includes(finding.id)) existing.findingIds.push(finding.id);
      if (finding.reason.toLowerCase().startsWith("conflict:")) {
        existing.priority = Math.min(existing.priority, priority) as 1 | 2 | 3;
        existing.text = questionFor(finding, topic);
      }
      continue;
    }
    grouped.set(key, { priority, text: questionFor(finding, topic), findingIds: [finding.id] });
  }
  return [...grouped.values()].sort((a, b) => a.priority - b.priority || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
}

export function compileChecklist(findings: Finding[]): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  for (const finding of findings) {
    if ((finding.category === "deliverable" || finding.category === "feature") && confirmedQuote(finding)) {
      items.push({ text: finding.quote, done: false });
    }
  }
  const seenTopics = new Set<string>();
  for (const finding of findings) {
    if (finding.label !== "Unclear" && finding.label !== "Missing") continue;
    const topic = topicFor(finding);
    const key = topic.toLowerCase();
    if (seenTopics.has(key)) continue;
    seenTopics.add(key);
    items.push({ text: `Confirm: ${topic}`, done: false });
  }
  return items;
}
