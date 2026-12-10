# spec-first (lean)

Claude Code plugin: the project owner sets intent and acceptance criteria; Claude owns the implementation.

This branch follows Anthropic's « Unhobbling agent harnesses » guidance (claude.dev, 2026-12-08):
- The spec is protected before the go: three independent sub-agents review it, then one more checks that no criterion is stricter than the owner needs (over-engineering, unreachable tolerances). What changes the outcome goes to the owner.
- No scripted run. After the owner's go, the main agent builds the spec itself under a `/goal` loop and delegates to sub-agents only when it pays.
- No fixed roles, effort floors or turn caps. The session's model and effort apply; effort is raised before instructions are added. Two backstops remain: a review panel of at most 8 members, and repair rounds that stop when a round closes no defect (five at most).
- Verification stays, on finished work, for every spec however small: an independent review whose panel the main agent designs for each spec. `workflows/review.js` runs that panel in parallel and reports every finding and each criterion's status; it never chooses the panel. An inline spec is reviewed from its text alone (`specBrief`).
- Problems with the task or environment are written to `.spec-first/notes/<spec>.md` and read by the review.

## Install

```
/plugin marketplace add Singeon0/spec-first
/plugin install spec-first@spec-first
```

Invoke with `/spec-first`; it stays active until you say stop.

## Measure before adopting

Run the same real spec on `main` and on `lean`, and compare wall time, tokens (`/usage` or the transcript), and defects found after the end. The evals in `skills/spec-first/evals` describe situations written for the `main` branch; several no longer apply.

## Test

`node tests/review.test.mjs`
