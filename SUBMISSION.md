# BriefReady - Round 2 submission answers (CodeElitePune)

Team: BriefReady Solo | Leader: Harsh Kumar | Solo participant, no other members.

## The list of features you completed
Paste one vague client request and get, in the browser:
- Original text shown unchanged, with exact-quote highlights; click a finding to jump to its span and back
- Findings labelled Confirmed, Unclear or Missing; Confirmed only with a verbatim quote verified by code
- Vague-word and hedge detection (modern, fast, soon, maybe, around, aproximately, haven't decided, ...)
- Missing-detail checklist (pages, features, deadline, budget, content, hosting, revisions, definition of done, payment terms)
- Conflict detection (unlimited revisions with a budget or deadline, payment or login named without a method, platform missing for an app)
- Editable brief built only from Confirmed quotes, copy and download as Markdown
- Editable checklist and ranked (P1 to P3), editable, copyable client questions
- Prompt-injection masking: instruction-like text in the request is shown as plain text and never used
- Stale-analysis guard: copy and download are disabled after the request is edited until re-analysed
- Four one-click demo scenarios, keyboard-accessible tabs, works at 360px width
- No backend, account, analytics or network request on Analyse

## Technology and implementation details
React 19, Vite 7, TypeScript and plain CSS; Vitest for tests (30 passing). Static site, no backend.
`analyse(text)` is a pure deterministic function: normalise, mask instruction-like text, split into sentences and clauses, run rules (hedges, vague terms, dates, amounts, responsibilities, exclusions), detect conflicts, then every candidate passes one exact-quote verifier before it can be Confirmed. Missing items are computed by code from a fixed checklist. Offsets stay exact in the original text because matching runs on a one-for-one normalised copy.
Technically hard parts: keeping exact source offsets through quote and whitespace normalisation, limiting a hedge to its own phrase (comma, dash and "but" clause splitting, list-heading inheritance), and an invariant check that every Confirmed item is verbatim in the source (500-input fuzz test). No AI model or API is used at runtime.

## What changed from your original proposal, and why
- The optional AI extractor from the plan was NOT built in Round 2. The deterministic core is complete and private; the AI step moves to Round 3 behind the same verifier.
- Added during the build: prompt-injection masking, stale-analysis guard, Markdown download, demo scenarios.
- Hardened after adversarial testing: misspelled hedges, "haven't decided", bullets under a hedged heading, competitor examples, and bracketed SYSTEM-style injection no longer produce Confirmed items.

## What does NOT work yet
- English only; mixed-language text (for example Hinglish) is only partly understood.
- A retraction later in a long sentence ("iOS and Android ..., though we haven't decided on Android") demotes the retracting clause but the earlier mention can stay Confirmed. This is Round 3 improvement 3.
- Numbers written in words ("a couple thousand", "three or four") are flagged only by their hedge words, not parsed.
- No AI extraction, no saved history, no reply loop yet.
- User testing with real people has not been done; no results are claimed.

## Your three improvements for Round 3
1. **Optional AI extractor behind the same gate.** Bring-your-own-key, browser-only, opt-in. Model output must pass the existing exact-quote verifier, so an unverified quote can never become Confirmed. Measured on a labelled corpus of 30 briefs: Confirmed precision stays 100%, and recall of vague terms and unclear items is reported against rules-only. For the user: better handling of messy, unusual wording without losing trust in the quotes.
2. **Client reply loop with provenance diff.** Paste the client's answers back; each is mapped to the open question and upgrades Missing or Unclear items to Confirmed only with a verbatim quote from the reply, then a v1 to v2 brief diff shows exactly what changed and where it came from. For the user: the brief becomes complete through the real back-and-forth instead of a one-shot analysis.
3. **Cross-clause contradiction and retraction guard.** Detect later clauses that retract, negate or conflict with earlier ones (two different deadlines, fixed price versus time and materials, "haven't decided if we're even doing Android") and demote both sides. Checked against a conflict test corpus. For the user: no stale or contradicted requirement slips into the brief as Confirmed.

## Links (fill in after publishing)
- Live product: https://harsh07032004.github.io/briefready/
- Public repository: https://github.com/harsh07032004/briefready
- Round 2 PDF (Drive, Anyone with the link, Viewer): TBD

## Credits and AI disclosure
Libraries: react, react-dom, vite, @vitejs/plugin-react, typescript, vitest, @types/react, @types/react-dom. No templates, datasets or external services. AI tools (ChatGPT, Gemini, Claude) assisted with planning, code implementation and review; the app makes no AI calls at runtime.
