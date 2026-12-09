# BriefReady architecture

## Runtime shape

BriefReady is a static, client-side Vite application. `src/ui/App.tsx` owns the pasted request and editable output drafts. It calls the pure `analyse(text, extra?)` function from `src/core/analyse.ts`. No UI component implements analysis rules, and the analyzer has no browser or network dependency.

```text
Paste request
     |
     v
Normalize CRLF once, preserve all other source text
     |
     v
Mask instruction-like ranges for detection, keeping offsets
     |
     v
Split sentences and hedged clauses -> deterministic rule candidates
     |                                         optional candidates use same path
     +-------------------------+-----------------------------+
                               v
                   Quote verification gate
                   exact -> exact search -> typography/space tolerance
                               |
                               v
                 labels -> conflicts -> missing topics
                               |
                               v
           brief + checklist + ranked questions + highlights
```

Masking affects rule detection only. The original request shown in the UI is retained after the one CRLF-to-LF normalization.

## Core modules

- `types.ts`: categories, labels, candidates, findings, questions, and result shape.
- `normalise.ts`: CRLF normalization, matching-copy helpers, and source-span trimming.
- `segment.ts`: sentence splitting that protects decimal points and `e.g.`, `i.e.`, and `etc.`, plus clause boundaries at `but` and hedged alternatives.
- `lexicon.ts`: explicit vague, hedge, deliverable, feature, platform, and format terms.
- `rules.ts`: instruction-like text masking and deterministic candidate generation.
- `verify.ts`: exact source check, fallback exact search, then whitespace and curly-quote tolerance mapped to the real source span. Accepted quotes are replaced with the exact original slice.
- `label.ts`: Confirmed/Unclear enforcement and safe user-label helpers.
- `conflicts.ts`: conflicts such as unlimited revisions with a budget/deadline, relative dates with many deliverables, unstated payment/auth methods, low budget with an app/store, and contradictory counts.
- `compile.ts`: Markdown brief, editable checklist, and ranked/deduplicated questions.
- `analyse.ts`: pure orchestration, Missing-topic inventory, unclassified spans, and runtime assertions for the Confirmed invariant.

## Quote and label safety

Rule and injected candidates pass through `verifyCandidate`. A quote with no source occurrence is put in `Result.dropped`. A candidate with a wrong supplied offset can be found by exact search. Typography/whitespace tolerance maps the candidate back to a real span and returns that exact source slice; words, numbers, negation, and case are not fuzzy-matched.

Before returning, `analyse` asserts for every Confirmed finding that:

1. `quote`, `start`, and `end` are present.
2. `original.slice(start, end) === quote`.
3. The quote contains no configured vague or hedge term.

The UI applies the same vague/hedge check before allowing a user to promote a finding. User edits remain in React memory and are not persisted.

## Missing topics and compilation

Missing findings are created with a null quote only when the corresponding topic has no Confirmed or Unclear coverage. Relative dates cover the deadline topic but remain Unclear; the app never calculates a calendar date. Hosting/domain is asked only when a website or app is present. Platform is asked only when an app is present.

The first five brief sections contain only exact Confirmed quotes. Empty sections use `To be confirmed`. Unclear and Missing items appear under Open items. Checklist items include each Confirmed deliverable/feature plus one `Confirm: ...` row per unresolved topic. Questions are deduplicated by topic, sorted by priority, and the interface shows the first seven with a Show all option.

## UI and privacy decisions

Plain CSS uses the supplied palette, Georgia headings, system sans body, monospace labels, square corners, and 1px borders. The interface has no UI kit. React renders request text as text nodes; it never treats pasted text as HTML. Instruction-like content is masked from detection and shown through a small notice.

The request exists only in in-memory component state. There is no `localStorage`, cookie, analytics, backend, database, external API, or runtime fetch. Clipboard copy uses the browser clipboard when available and a textarea fallback otherwise. The optional AI step is not built.

## Known limits

The rules are deterministic and English-focused. They recognize configured words and patterns; they may miss paraphrases or ambiguous topic boundaries. The unclassified panel shows unrecognized text. Users must review every result with the client before treating the brief as an agreement.
