import { useEffect } from "react";
import type { Finding } from "../core/types";

interface HighlightedTextProps {
  original: string;
  findings: Finding[];
  activeFindingId: string | null;
  onActivate: (id: string) => void;
}

const labelRank: Record<string, number> = { Confirmed: 1, Unclear: 2, Missing: 0 };

export function HighlightedText({ original, findings, activeFindingId, onActivate }: HighlightedTextProps) {
  useEffect(() => {
    if (!activeFindingId) return;
    const marker = document.getElementById(`source-marker-${activeFindingId}`);
    if (!marker) return;
    marker.scrollIntoView({ behavior: "smooth", block: "center" });
    marker.focus({ preventScroll: true });
  }, [activeFindingId, findings]);

  const spans = findings.filter((finding) => finding.quote && finding.start !== null && finding.end !== null);
  const boundaries = [...new Set([0, original.length, ...spans.flatMap((finding) => [finding.start!, finding.end!])])]
    .filter((index) => index >= 0 && index <= original.length)
    .sort((a, b) => a - b);
  const renderedIds = new Set<string>();

  if (original.length === 0) return <p className="empty-source">Your original request will appear here after analysis.</p>;

  return (
    <p className="source-text">
      {boundaries.slice(0, -1).map((start, index) => {
        const end = boundaries[index + 1];
        if (end <= start) return null;
        const active = spans.filter((finding) => finding.start! < end && finding.end! > start);
        const slice = original.slice(start, end);
        if (active.length === 0) return <span key={`${start}-${end}`}>{slice}</span>;

        const primary = [...active].sort((a, b) => labelRank[b.label] - labelRank[a.label] || (a.end! - a.start!) - (b.end! - b.start!))[0];
        const markerFinding = active.find((finding) => !renderedIds.has(finding.id));
        const markerId = markerFinding ? `source-marker-${markerFinding.id}` : undefined;
        if (markerFinding) renderedIds.add(markerFinding.id);
        const ids = active.map((finding) => finding.id).join(" ");
        const focused = active.some((finding) => finding.id === activeFindingId);
        return (
          <mark
            key={`${start}-${end}`}
            id={markerId}
            tabIndex={-1}
            className={`source-highlight highlight-${primary.label.toLowerCase()}${focused ? " is-focused" : ""}`}
            data-finding-ids={ids}
            aria-label={`${primary.label}. ${slice}`}
            onClick={() => onActivate(primary.id)}
          >
            {slice}
          </mark>
        );
      })}
    </p>
  );
}
