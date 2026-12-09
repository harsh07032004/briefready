# BriefReady project overview

Prepared 7 December 2026 from the supplied BriefReady Round 2 pack.

## Purpose

BriefReady helps a freelancer or small team review one pasted project request before agreeing to work. It highlights what the client said, separates confirmed requirements from unclear wording and missing decisions, and prepares an editable brief, checklist, and ranked questions.

## Implemented product

- Paste one request, load the included example, switch between four built-in demo scenarios (*Vague startup*, *Scope & revision conflict*, *Prompt-injection test*, *Clear logo brief*), analyse it (`Ctrl+Enter` supported), or clear the workspace. The app accepts up to 10,000 characters.
- Keep the normalized original text visible. CRLF becomes LF once; all other source wording stays unchanged.
- Highlight quote-backed Confirmed and Unclear findings in the original with bidirectional navigation: clicking a finding scrolls to its source span, and clicking a highlighted span jumps to and scrolls its finding card into view.
- Protect against stale exports: if the request text changes after analysis, BriefReady displays a warning banner with a one-click **Re-analyse now** action and disables Copy/Download until refreshed.
- Filter findings in the Review tab by **All**, **Confirmed**, **Unclear**, or **Missing** (or via the summary count chips).
- Surface meaningful uncovered clauses in **Other wording not classified**, including substantive residuals inside partially recognized sentences.
- Detect deliverables, features, constraints, dates, responsibilities, exclusions (including curly apostrophes), vague terms, hedge language, relative dates, missing topics, and conflicts (including independent payment-method vs authentication-method checks and budget-range handling).
- Mark each item Confirmed, Unclear, or Missing. Missing has no quote. A user cannot promote a quote to Confirmed if the quote is vague, hedged, or does not match the stored source span.
- Provide a notice when instruction-like content appears. Masked ranges are excluded from rules, conflict checks, and missing-topic checks; the content stays plain text and cannot change the analysis.
- Create an editable Markdown brief with Deliverables, Features, Constraints and exclusions, Dates, Responsibilities, and Open items sections, plus a browser-local **Download .md** action and inline overwrite confirmation before regenerating over manual edits.
- Create an editable and tickable checklist with stable row keys so typing never loses focus. Confirmed deliverables and features become checklist rows, with `Confirm:` rows for unresolved topics.
- Generate polite, prioritized client questions, show the first seven, and let the user show all, edit, remove, add, and copy them.
- Copy the brief, checklist, or questions with browser clipboard support and a textarea fallback.
- Stay in memory only. There is no account, backend, database, analytics, local storage, runtime AI, or external API call.
- Adapt the interface to narrow viewports, including 360px; use keyboard focus styling, WAI-ARIA Arrow/Home/End tablist navigation, labels, and live result announcements.

## Verified-quote gate

Rule candidates and any optional injected candidates use the same verifier. It checks the supplied source offsets, then searches for the exact quote, then allows only whitespace and curly-quote typography tolerance mapped back to the source. The accepted quote is always reset to the exact original slice. Words, numbers, negations, and case are not fuzzy-matched.

Before `analyse()` returns, code asserts that every Confirmed finding has a quote, has an exact source span, and contains no configured vague or hedge term. Unverified candidates go to `Result.dropped` and do not enter findings or the brief.

## What Round 2 shipped (core strengths)

1. Verified-quote gate: nothing is Confirmed unless code finds the exact quote in the original.
2. Unsettled-decision and conflict detection (e.g. unlimited revisions + small budget + short deadline).
3. Ranked, ready-to-send client questions generated from every Unclear and Missing item.

## Round 3 commitments

1. **Optional AI extractor behind the same gate.** Bring-your-own-key, called from the browser only when the user turns it on. Whatever the model returns must pass the existing exact-quote verifier, so an unverified quote can never become Confirmed. Measured on a labelled corpus of 30 briefs: Confirmed precision must stay 100% while recall of vague terms and unclear items is reported against rules-only.
2. **Client reply loop with provenance diff.** Paste the client's answers back. The app maps each reply to the open question, upgrades Missing or Unclear items to Confirmed only with a verbatim quote from the reply, and shows a v1 to v2 brief diff with the source of every change.
3. **Cross-clause contradiction and retraction guard.** Detect when a later clause retracts, negates or conflicts with an earlier one (two different deadlines, "fixed price" versus "time and materials if scope grows", "we haven't decided if we're even doing Android"), and demote both sides instead of leaving the first match Confirmed. Checked against a conflict test corpus.

## Project layout

```text
src/core/       Pure analyzer, segmentation, lexicon, verifier, rules, conflicts, compilers, types
src/ui/         React interface and plain CSS
tests/          Vitest acceptance, quote-verifier, edge-case, and 500-input fuzz tests
dist/           Compiled static site from the successful production build
README.md       Setup, usage, AI disclosure, testing script, GitHub/Vercel/Pages steps
DEMO_GUIDE.md   2-minute live demonstration walkthrough and manual check
ARCHITECTURE.md Analysis pipeline, safety invariant, and design choices
SUBMISSION.md   Round 2 submission response draft and publication/testing status
```

## Stack and direct libraries

Vite + React + TypeScript + Vitest + plain CSS. Direct packages from `package.json`:

- `react`
- `react-dom`
- `vite`
- `@vitejs/plugin-react`
- `typescript`
- `vitest`
- `@types/react`
- `@types/react-dom`

There is no UI kit, template, dataset, backend, or database. The app has no runtime model or API. AI disclosure: ChatGPT and Gemini assisted with code implementation and hardening; AI tools assisted with planning in the submitted Round 1 plan.

## Run locally in PowerShell

Node.js **20.19+ or 22.12+** is recommended for Vite 7. Open PowerShell in this project folder and run one command per line:

```powershell
node -v
npm ci
npm run check
npm run dev
```

After `npm run dev`, open the `Local` URL printed by Vite, normally `http://localhost:5173/`. Choose **Load example** or a **Demo scenario**, then **Analyse request**. The production build is in `dist/`; Vite uses the relative asset base `./` for static hosting.

## Verification completed

- `npm install`: succeeded; 95 packages installed and 0 vulnerabilities reported.
- `npm run check` (`npm test && npm run build`): succeeded; **20 Vitest tests passed**, including T1-T8, global quote/brief invariants, quote verifier fallbacks, curly-quote negations, independent payment/auth conflict detection, budget-range vs conflict handling, `4K video` false-positive prevention, word-boundary constraint slicing, prompt-injection masking across conflicts and missing topics, payment-terms tracking, partial-sentence unclassified residuals, and a **500-input deterministic fuzz invariant test**.
- `npm run build`: succeeded with TypeScript compilation (`tsc -b`) and Vite production output (`dist/`).
- No external user study was conducted. The README and SUBMISSION include a short script and blank result rows for 2-3 participants; no results are invented.

## Not included in this build

- The optional AI extractor is **Planned, not built**. The rules-only app is complete and works without it.
- No public source repository or hosted deployment was created. No GitHub repository URL was provided. README contains PowerShell steps for GitHub, Vercel, and GitHub Pages.
- The analyzer is deterministic and English-focused. It may leave unusual paraphrases unclassified, so a human should review the request and every output before sending.
