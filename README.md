# spec-first (lean)

Claude Code plugin: the project owner sets intent and acceptance criteria; Claude owns the implementation.

This branch follows Anthropic's « Unhobbling agent harnesses » guidance (claude.dev, 2026-12-08):
- An interview comes before every spec, however small: after reading the recorded decisions and the code the request touches, the main agent asks the owner one question at a time, each with its recommendation, about what he expects, what is unclear, and every choice that changes numerical results, cost or speed by an order of magnitude, compatibility, or what the user sees (computing in FP32 instead of FP16 is his call; libraries, code structure and tests are never asked). He can answer « décide ». A summary he approves ends it. Answers go into the spec's Décisions section, lasting ones into `.spec-first/decisions.md`, read before the next interview. A choice of these kinds that only appears during the run waits for him while the rest goes on.
- The spec is protected before the go: three independent sub-agents review it, then one more checks that no criterion is stricter than the owner needs (over-engineering, unreachable tolerances). What changes the outcome goes to the owner.
- No scripted run. After the owner's go, the main agent directs the build under a `/goal` loop: it designs, splits and merges, and writes no code itself.
- Two fixed roles (owner's rule, 2026-12-22): Sonnet agents at xhigh effort write all the code, tests and repairs; Opus agents at xhigh effort do all the reviews, of the spec and of the result. The main session keeps the model it was started with.
- Limited reviews: one member per distinct area, five at most, then one or two after a repair (`workflows/review.js` enforces both). Only blocking and major defects are repaired between rounds, a round that passes ends the review, a family of defects that fails twice is redesigned, and rounds stop when one closes nothing (five at most). Each part is reviewed as soon as it is stable, after one run of the full suite.
- Thresholds, tolerances, durations and memory figures are recorded (*relevés*), not blocking, unless the owner named the figure as the goal or the gap is gross enough to reveal a bug.
- Verification stays, on finished work, for every spec however small: an independent review whose panel the main agent designs for each spec. `workflows/review.js` runs that panel in parallel and reports every finding and each criterion's status; it never chooses the panel. An inline spec is reviewed from its text alone (`specBrief`).
- Problems with the task or environment are written to `.spec-first/notes/<spec>.md` and read by the review.
- From Anthropic's « Our PRs doubled every 45 days » (claude.dev, 2026-12-08): a re-run after a repair replays the repaired defects and checks the repair diff instead of reviewing everything again; a major defect that predates the spec and breaks no criterion is reported to the owner without blocking (a blocking one still blocks; a member marks a defect pre-existing only after checking it at the base commit); a repeated defect is one finding with its places; defects the owner finds after the end are recorded in `.spec-first/escaped.md` (committed, pruned once covered; only while the skill is active, so invoke `/spec-first` to report one) and read when the next spec and panel are written.
- Escaped defects feed later reviews: each `.spec-first/escaped.md` entry records the faulty commit, its parent, the place and a failure scenario, so it can become a case of a review eval set (such as Claude Code's code-review eval); a defect that follows a pattern adds a one-line rule to the project's `REVIEW.md`, which every review panel member is told to apply and which `/code-review` reads too.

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
