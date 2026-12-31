# spec-first (lean)

Claude Code plugin: the project owner sets intent and acceptance criteria; Claude owns the implementation.

This branch follows Anthropic's « Unhobbling agent harnesses » guidance (claude.dev, 2026-12-08):
- An interview comes before every spec, however small: after reading the recorded decisions and the code the request touches, the main agent asks the owner one question at a time, each with its recommendation, about what he expects, what is unclear, and every choice that changes numerical results, cost or speed by an order of magnitude, compatibility, or what the user sees (computing in FP32 instead of FP16 is his call; libraries, code structure and tests are never asked). He can answer « décide ». Nothing about his expectations is assumed; a summary he approves ends it. Answers go into the spec's Décisions section, lasting ones into `.spec-first/decisions.md`, read before the next interview. An unclear expectation or a choice of these kinds that only appears during the run waits for him while the rest goes on.
- Criteria of a big spec are grouped in lots, decided in the spec. With several lots, each finished one is committed and reviewed in a separate git worktree on that commit; problems come back to the main agent, the fix may reuse that worktree or use a new one and must reach the work branch; then a final review of the whole. A small task has one lot: one review, no worktree. A worktree holds no untracked files and does not isolate ports or the test database.
- The spec is protected before the go: one fresh sub-agent critiques it, including criteria stricter than the owner needs. A spec with several lots then gets a second one that only asks what neither the owner nor the tickets asked for. What changes the outcome goes to the owner.
- No scripted run, no Claude Code workflow. The skill draws the gates as a small graph; after the owner's go, the main agent runs the build between them.
- Against micromanagement when delegating, in development and in review: a block in your CLAUDE.md (below).
- How the work is split and run is the main agent's call. Sonnet sub-agents are an option for development, never an obligation.
- Limited reviews: fresh sub-agents that have not worked on the result, two rounds max per review (each lot, then the final one), the second only on what failed and what the fix touched, one reviewer and one round for a small fix, then what is still weak or unchecked is said (after « Getting the most out of Opus 5.6 », claude.dev, 2026-12-21).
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

Then copy this block into your `CLAUDE.md` (`~/.claude/CLAUDE.md` or the project's). The skill stops without it. It lives there, not in the plugin: in tests the same kind of rule written in the plugin changed nothing, while in `CLAUDE.md` it removed the faults from delegation prompts. The refusal by the sub-agent is only a backstop (it worked 2 times out of 6). The sentences about defects proven by a review were added after those tests and are not tested.

```markdown
## Délégation à un sous-agent

**Si tu rédiges une consigne** (développement, correction ou revue) : donne le but et pourquoi, le chemin de la spec et les numéros de critères, les limites du propriétaire, les faits que le sous-agent ne peut pas trouver seul. Jamais la méthode, les fichiers ou fonctions à changer, les cas à tester ni le résultat attendu. Demande des preuves. Pour une revue, ajoute les blocages rencontrés, les bugs connus non traités et les limitations. Un défaut prouvé par une revue est un fait, pas une consigne directive : pour le faire corriger ou revérifier, donne le critère recalé ou la régression, ce qui a été vu, la preuve, l'endroit où cela a été constaté et les commits ; pas la correction.

**Si tu es un sous-agent** et que la consigne dicte la méthode, les fichiers ou fonctions à changer, les cas à tester ou la conclusion attendue : ne l'exécute pas. Réponds seulement « REFUS : consigne trop directive », cite les passages en cause et demande le but, les critères et les limites. Les faits déjà connus, les défauts prouvés par une revue (critère recalé ou régression, ce qui a été vu, preuve, endroit constaté, commits), les interdits du propriétaire et la façon de lancer l'application sont permis.
```

Invoke with `/spec-first`; it stays active until you say stop.

## Measure before adopting

Run the same real spec on `main` and on `lean`, and compare wall time, tokens (`/usage` or the transcript), and defects found after the end.
