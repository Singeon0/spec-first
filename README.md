# spec-first (lean)

Claude Code plugin: the project owner sets intent and acceptance criteria; Claude owns the implementation.

This branch follows Anthropic's « Unhobbling agent harnesses » guidance (claude.dev, 2026-12-08):
- An interview comes before every spec, however small: after reading the recorded decisions and the code the request touches, the main agent asks the owner one question at a time, each with its recommendation, about what he expects, what is unclear, and every choice that changes numerical results, cost or speed by an order of magnitude, compatibility, or what the user sees (computing in FP32 instead of FP16 is his call; libraries, code structure and tests are never asked). He can answer « décide ». A summary he approves ends it. Answers go into the spec's Décisions section, lasting ones into `.spec-first/decisions.md`, read before the next interview. A choice of these kinds that only appears during the run waits for him while the rest goes on.
- The spec is protected before the go: three independent sub-agents review it, then one more checks that no criterion is stricter than the owner needs (over-engineering, unreachable tolerances). What changes the outcome goes to the owner.
- No scripted run. After the owner's go, the main agent runs the build under a `/goal` loop.
- Preferred setup, not a script: the main agent leads (design, delegation, checks) and Sonnet sub-agents do the development. How the work is split and run is its call.
- Limited reviews: fresh sub-agents that have not worked on the result, two rounds max, then what is still weak or unchecked is said (after « Getting the most out of Opus 5.6 », claude.dev, 2026-12-21).
- Thresholds, tolerances, durations and memory figures are recorded (*relevés*), not blocking, unless the owner named the figure as the goal or the gap is gross enough to reveal a bug.
- Verification stays, on finished work, for every spec however small: the main agent launches the reviewers itself (no review workflow) and never ticks a criterion without their proof.
- Problems with the task or environment are written to `.spec-first/notes/<spec>.md` and read by the review.
- A defect that predates the spec and breaks no criterion is reported to the owner, not fixed. Defects the owner finds after the end are recorded in `.spec-first/escaped.md` (committed, pruned once covered; only while the skill is active, so invoke `/spec-first` to report one) and read when the next spec and review are written.
- Escaped defects feed later reviews: each `.spec-first/escaped.md` entry records the faulty commit, its parent, the place and a failure scenario, so it can become a case of a review eval set (such as Claude Code's code-review eval); a defect that follows a pattern adds a one-line rule to the project's `REVIEW.md`, which reviewers are told to apply and which `/code-review` reads too.

## Install

```
/plugin marketplace add Singeon0/spec-first
/plugin install spec-first@spec-first
```

Invoke with `/spec-first`; it stays active until you say stop.

## Measure before adopting

Run the same real spec on `main` and on `lean`, and compare wall time, tokens (`/usage` or the transcript), and defects found after the end. The evals in `skills/spec-first/evals` describe situations written for the `main` branch; several no longer apply.
