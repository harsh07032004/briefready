import { isConfirmableQuote } from "../core/label";
import type { Finding, Label } from "../core/types";

interface FindingCardProps {
  finding: Finding;
  active: boolean;
  onActivate: (id: string) => void;
  onLabelChange: (id: string, label: Label) => void;
}

export function FindingCard({ finding, active, onActivate, onLabelChange }: FindingCardProps) {
  const canConfirm = finding.quote !== null && isConfirmableQuote(finding.quote);
  return (
    <article
      id={`finding-card-${finding.id}`}
      className={`finding-card finding-${finding.label.toLowerCase()}${active ? " finding-active" : ""}`}
    >
      <div className="finding-copy">
        <div className="finding-meta">
          <span className={`status-marker status-${finding.label.toLowerCase()}`} aria-hidden="true" />
          <span className={`status-word status-word-${finding.label.toLowerCase()}`}>{finding.label}</span>
          <span className="finding-category">{finding.category.replace("_", " ")}</span>
          {finding.source === "ai" && <span className="source-tag">candidate</span>}
          {finding.source === "user" && <span className="source-tag">your label</span>}
        </div>
        {finding.quote ? (
          <button type="button" className="finding-quote" onClick={() => onActivate(finding.id)}>
            “{finding.quote}”
          </button>
        ) : (
          <p className="finding-quote missing-quote">{finding.reason.replace(/^Missing:\s*/i, "")}</p>
        )}
        <p className="finding-reason">{finding.reason}</p>
      </div>
      {finding.quote ? (
        <label className="label-control">
          <span className="sr-only">Change label for {finding.quote}</span>
          <select value={finding.label} onChange={(event) => onLabelChange(finding.id, event.target.value as Label)}>
            <option value="Confirmed" disabled={!canConfirm}>Confirmed</option>
            <option value="Unclear">Unclear</option>
          </select>
          {!canConfirm && finding.label === "Unclear" && <span className="sr-only">This quote contains vague or hedging language and cannot be Confirmed.</span>}
        </label>
      ) : (
        <span className="fixed-label">Missing</span>
      )}
    </article>
  );
}
