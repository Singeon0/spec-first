# spec-first (lean)

Claude Code plugin: the project owner sets intent and acceptance criteria; Claude owns the implementation.

This branch follows Anthropic's « Unhobbling agent harnesses » guidance (claude.dev, 2026-12-08):
- An interview comes before every spec, however small: after reading the recorded decisions and the code the request touches, the main agent asks the owner one question at a time, each with its recommendation, about what he expects, what is unclear, and every choice that changes numerical results, cost or speed by an order of magnitude, compatibility, or what the user sees (computing in FP32 instead of FP16 is his call; libraries, code structure and tests are never asked). He can answer « décide ». Nothing about his expectations is assumed; a summary he approves ends it. Answers go into the spec's Décisions section, lasting ones into `.spec-first/decisions.md`, read before the next interview. An unclear expectation or a choice of these kinds that only appears during the run waits for him while the rest goes on.
- The spec is protected before the go: one fresh sub-agent critiques it, including criteria stricter than the owner needs. What changes the outcome goes to the owner.
- No scripted run. After the owner's go, the main agent runs the build.
- How the work is split and run is the main agent's call. Sonnet sub-agents are an option for development, never an obligation.
- Limited reviews: fresh sub-agents that have not worked on the result, two rounds max, the second only on what failed and what the fix touched, one reviewer and one round for a small fix, then what is still weak or unchecked is said (after « Getting the most out of Opus 5.6 », claude.dev, 2026-12-21).
- Tests run for what changed, then the full suite once at the end; passing tests are not re-run on unchanged code. Work outside the request is flagged, not done.
- A fully validated spec is deleted at the end (committed checked first, then removed): the code says it. It is kept, trimmed, only while criteria stay open.
- Speed, duration, memory, tolerances and other figures are never criteria: they are notes in the spec, measured once and reported, so an unreachable figure cannot loop the run.
- Verification stays, on finished work, for every spec however small: the main agent launches the reviewers itself (no review workflow) and never ticks a criterion without their proof.
- Bugs and limitations met during the run (task, environment or plugin) are written to `.spec-first/notes/<spec>.md`, read by the review and kept to improve the plugin.
- A defect that predates the spec and breaks no criterion is reported to the owner, not fixed. Defects the owner finds after the end are recorded in `.spec-first/escaped.md` (committed, pruned once covered; only while the skill is active, so invoke `/spec-first` to report one) and read when the next spec and review are written.
- Escaped defects feed later reviews: each `.spec-first/escaped.md` entry records the faulty commit, its parent, the place and a failure scenario, so it can become a case of a review eval set (such as Claude Code's code-review eval); a defect that follows a pattern adds a one-line rule to the project's `REVIEW.md`, which reviewers are told to apply and which `/code-review` reads too.

## Install

```
/plugin marketplace add Singeon0/spec-first
/plugin install spec-first@spec-first
```

Invoke with `/spec-first`; it stays active until you say stop.

## Measure before adopting

Run the same real spec on `main` and on `lean`, and compare wall time, tokens (`/usage` or the transcript), and defects found after the end.
