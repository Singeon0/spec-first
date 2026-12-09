# spec-first (lean)

Claude Code plugin: the project owner sets intent and acceptance criteria; Claude owns the implementation.

This branch follows Anthropic's « Unhobbling agent harnesses » guidance (claude.dev, 2026-12-08):
- No scripted run. After the owner's go, the main agent builds the spec itself under a `/goal` loop and delegates to sub-agents only when it pays.
- No fixed roles, effort floors, turn caps or list sizes. The session's model and effort apply; effort is raised before instructions are added.
- Verification stays, on finished work, for every spec however small: an independent review whose panel the main agent designs for each spec. `workflows/review.js` runs that panel in parallel and merges findings; it never chooses the panel.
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
