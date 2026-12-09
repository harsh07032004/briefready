# BriefReady

BriefReady turns one pasted project request into an editable, quote-backed review. It separates confirmed details from vague wording and missing decisions, then drafts a brief, checklist, and ranked client questions.

The app runs entirely in the browser. It has no backend, account, database, analytics, external API, or runtime network call. The rules-only build works without an AI service.

## Requirements & run locally

- **Node.js**: **20.19+ or 22.12+** is recommended for Vite 7 (`node -v`).

Use PowerShell from the project folder. Each command is a separate line.

```powershell
node -v
npm ci
npm run check
npm run dev
```

`npm run check` runs the full Vitest suite (`npm test`) and the TypeScript + Vite production build (`npm run build`) together. You can also run `npm install`, `npm test`, and `npm run build` individually.

Open the local address Vite prints. Paste a client request, choose **Load example**, or click one of the four **Demo scenarios** (*Vague startup*, *Scope & revision conflict*, *Prompt-injection test*, *Clear logo brief*). Press **Analyse request** (or `Ctrl+Enter`). Filter or review each quote, change eligible labels, edit the brief/checklist/questions, and use the copy or **Download .md** buttons. If you edit the request after analysing, BriefReady shows a stale-review warning and disables copying/downloading until you re-analyse.

The request limit is 10,000 characters. Empty input receives a friendly message. See [DEMO_GUIDE.md](./DEMO_GUIDE.md) for a 2-minute live walkthrough.

## What the review means

- **Confirmed** is backed by a non-empty exact quote from the normalized original request. The quote cannot contain a configured vague or hedge term.
- **Unclear** quotes vague terms, hedges, relative dates, or conflicts that need a client decision.
- **Missing** has no quote because the request does not cover that checklist topic.
- A quoted finding can be promoted to Confirmed only when the quote passes the same check. Missing items have no quote and cannot be promoted.
- The brief's first five sections use only Confirmed quotes. Empty sections say `To be confirmed`; Open items list Unclear and Missing topics.
- Instruction-like text is masked from rule, conflict, and missing-topic checks, shown as plain text, and never executed or inserted into a brief as a finding. UI content is rendered by React as text; the app does not use `dangerouslySetInnerHTML`.

The analyzer is deterministic and English-focused. It is a first-pass drafting aid, not a complete language understanding system. Unusual wording (including meaningful uncovered clauses inside partially matched sentences) surfaces in the **Other wording not classified** panel; check the original and each generated item before sending.

## What Round 2 shipped (core strengths)

1. Verified-quote gate: nothing is Confirmed unless code finds the exact quote in the original.
2. Unsettled-decision and conflict detection (e.g. unlimited revisions + small budget + short deadline).
3. Ranked, ready-to-send client questions generated from every Unclear and Missing item.

## Round 3 commitments

1. **Optional AI extractor behind the same gate.** Bring-your-own-key, called from the browser only when the user turns it on. Whatever the model returns must pass the existing exact-quote verifier, so an unverified quote can never become Confirmed. Measured on a labelled corpus of 30 briefs: Confirmed precision must stay 100% while recall of vague terms and unclear items is reported against rules-only.
2. **Client reply loop with provenance diff.** Paste the client's answers back. The app maps each reply to the open question, upgrades Missing or Unclear items to Confirmed only with a verbatim quote from the reply, and shows a v1 to v2 brief diff with the source of every change.
3. **Cross-clause contradiction and retraction guard.** Detect when a later clause retracts, negates or conflicts with an earlier one (two different deadlines, "fixed price" versus "time and materials if scope grows", "we haven't decided if we're even doing Android"), and demote both sides instead of leaving the first match Confirmed. Checked against a conflict test corpus.

## Architecture and decisions

See [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md) for the complete implemented feature list and verification record. See [ARCHITECTURE.md](./ARCHITECTURE.md) for the pure analysis pipeline, source-offset rules, verification gate, missing-topic logic, and privacy decisions. See [SUBMISSION.md](./SUBMISSION.md) for the Round 2 response draft and publication/testing status. See [DEMO_GUIDE.md](./DEMO_GUIDE.md) for the live demonstration script.

The Round 1 plan PDF is `BriefReady_Round1_Plan.pdf`; the Round 2 progress PDF is `BriefReady_Round2_Build.pdf`.

## Stack and libraries

The app uses Vite, React, TypeScript, plain CSS, and Vitest. Direct libraries:

- `react`
- `react-dom`
- `vite`
- `@vitejs/plugin-react`
- `typescript`
- `vitest`
- `@types/react`
- `@types/react-dom`

No UI kit, runtime AI library, external dataset, code template, backend service, or database is used. Vite's relative `base: "./"` supports static hosting and GitHub Pages paths.

## AI disclosure

ChatGPT and Gemini assisted with code implementation, review, and hardening. AI tools assisted with planning in the submitted Round 1 plan. No AI model is called by this app at runtime, and no request text leaves the browser.

## User testing

No user-testing results are claimed. Run this short script with 2-3 people today and fill the result rows only after sessions happen:

1. Ask each participant to use a real or safely anonymized project request they are comfortable sharing.
2. Ask them to load or paste it, analyse it, locate one Confirmed quote, find an Unclear or Missing item, and edit the brief.
3. Ask them to copy the questions and say which question they would send first and why.
4. At a 360px-wide window, ask them to tab through the interface (including Arrow keys across the Review/Brief/Checklist/Questions tabs) and describe where they are unsure what to do.
5. Ask what the tool missed or labelled incorrectly. Do not collect confidential client text in a public report.

| Participant | Date | Request type | What was clear or confusing | Corrections / follow-up |
| --- | --- | --- | --- | --- |
| 1 |  |  |  |  |
| 2 |  |  |  |  |
| 3 |  |  |  |  |

## Optional AI

### Planned, not built

The optional AI extractor was skipped. The browser-only rules build is the complete working product. A later AI version must be opt-in, use a server-side environment key, mask contact details, treat the request only as data, return exact quote candidates, and send every candidate through the same verifier.

## Publish to GitHub

Create an empty public GitHub repository, open PowerShell in this project folder, and run one command per line. At the prompt, paste the repository's HTTPS clone URL.

```powershell
git init
git add .
git commit -m "Build BriefReady"
git branch -M main
$githubRepo = Read-Host "Paste the HTTPS clone URL of the empty GitHub repository"
git remote add origin $githubRepo
git push -u origin main
```

This archive is not connected to a public repository. These commands publish it after you choose a repository URL and authenticate with GitHub.

## Deploy to Vercel

Run these commands from the project folder:

```powershell
npm ci
npm run build
npx vercel --prod
```

Complete Vercel's project prompts and select Vite if asked. No environment variables are needed.

## GitHub Pages fallback

After publishing the source repository and building the site, run:

```powershell
npm run build
git add -f dist
git commit -m "Build GitHub Pages output"
git subtree push --prefix dist origin gh-pages
```

In the repository's **Settings > Pages**, choose deployment from the `gh-pages` branch and the root folder. Vite already uses the relative asset base `./`.
