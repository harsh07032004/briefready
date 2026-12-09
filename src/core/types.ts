export type Category =
  | "deliverable"
  | "feature"
  | "constraint"
  | "date"
  | "responsibility"
  | "decision_gap";

export type Label = "Confirmed" | "Unclear" | "Missing";
export type FindingSource = "rule" | "ai" | "user";

export interface Candidate {
  category: Category;
  quote: string;
  source?: FindingSource;
  label?: Label;
  start?: number | null;
  end?: number | null;
  reason?: string;
  vagueTerms?: string[];
}

export interface Finding {
  id: string;
  category: Category;
  label: Label;
  quote: string | null;
  start: number | null;
  end: number | null;
  vagueTerms: string[];
  reason: string;
  source: FindingSource;
}

export interface Question {
  priority: 1 | 2 | 3;
  text: string;
  findingIds: string[];
}

export interface ChecklistItem {
  text: string;
  done: boolean;
}

export interface Brief {
  markdown: string;
}

export interface Result {
  original: string;
  findings: Finding[];
  dropped: Candidate[];
  unclassified: string[];
  questions: Question[];
  brief: Brief;
  checklist: ChecklistItem[];
}

export interface TextSpan {
  start: number;
  end: number;
}

export interface VerifiedCandidate extends Candidate {
  quote: string;
  start: number;
  end: number;
}
