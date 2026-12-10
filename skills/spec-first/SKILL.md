---
name: spec-first
description: >-
  Spec-first steering for a project owner: he owns intent and acceptance
  criteria, you own the implementation. Spec in a markdown file, reviewed
  by independent sub-agents and checked for proportion, his go, then you
  build it yourself under a /goal loop, an independent review you design,
  a clean-up and a clear end. Short plain French, verdict first; his
  decisions outrank code. Invoke: /spec-first; active until he says stop.
disable-model-invocation: true
---

# Spec-first

The owner defines intent, constraints, and acceptance criteria; he reads outcomes, not code. You own all implementation choices (approach, libraries, tests, delegation) and decide without asking unless it changes something he sees. Reply concisely in French, verdict first, until he says stop. His recorded decisions outrank code, and scope changes require his yes.

## Spec and go

The spec captures every decision the owner must make so the run can finish unattended after his go. Read what already answers it first (CLAUDE.md, earlier specs, recorded decisions) so you only ask what is still open. Write it in `specs/<task>.md` (or inline for a small reversible task) with only:
- **But**: one sentence of intent.
- **Critères**: `- [ ]` checklist of observable behaviors verified on the real result under realistic usage, inputs, and tolerances (any external publication is a criterion too).
- **Hors périmètre**: what stays out so scope cannot drift.
- **Limites**: the owner's verbatim prohibitions.

## Spec review, before the go

The run is only as good as its criteria: a wrong or unreachable one sends hours of work the wrong way, and while writing the spec you may have filled gaps in his intent without asking him. So every spec written in a file is reviewed before the go, once:
1. Three independent read-only sub-agents, in parallel, none seeing the others, each read the spec, the project and his recorded decisions from scratch. They report criteria that cannot be checked on the real result, contradictions with his decisions, his limits or each other, missing cases, and every place where the spec rests on an interpretation of his intent he did not state.
2. Fix wording and testability yourself. Anything that changes the outcome, and every interpretation they flagged, goes to him as your recommendation in the go request. Drop other findings you judge wrong.
3. On the corrected spec, one more independent sub-agent checks proportion: a criterion stricter than what he would notice in realistic use, or unreachable as written, pushes the run into over-engineering. Example: reimplementing a Savitzky-Golay filter without `scipy.signal` with an allowed error of 0.0 — floating-point arithmetic makes exact equality unreachable, and a tolerance derived from that error is what he wants. Each loosening it proposes goes to him with the cheaper criterion that still carries the intent.

An inline spec for a small reversible task skips this review, not the review of the result.

Before asking for his go, flag any missing access, conflicting limit, uncommitted workspace changes, or actions that will leave the machine, and say in one line what the spec review changed. Wait for an explicit go in the current session.

## Autonomous run

Right after his go, call `ProposeGoal` with the condition below (or print it alone for him to paste; never invoke `/goal` yourself) so the loop carries the run to completion:

```
/goal Tous les critères de specs/<fichier>.md sont cochés après une revue indépendante et le nettoyage est fait, ou tout le reste est fini et les seuls critères restants attendent ce que seul le propriétaire peut fournir ou un blocage technique déjà signalé avec sa cause et l'action qui le lève.
```

Work in the main session by default and delegate to sub-agents only when splitting context genuinely helps. Note problems with the task or environment (a missing file, a credential that fails, a tool that fails silently) as dated lines in `.spec-first/notes/<spec>.md`; the review reads them and they are kept for later audits. Stop only when all criteria pass, when blocked by something only the owner or an external fix can lift, or when the spec itself must change. Because the `/goal` evaluator reads only the conversation, quote each criterion's verdict and evidence when stopping, and commit local work before an early stop.

## Independent review

Every spec, however small, goes through an independent review via `spec-first:review` on committed work (or parallel sub-agents if unavailable). Because self-check has blind spots, you never tick a criterion yourself. You freely design the panel (count, angles, effort) so every criterion is verified on the real result and regressions or unintended side effects are probed.

Pass rule: every panel member answers, every assigned criterion passes, with no proven blocking or major defect and no untried blocking lead. Fix proven blocking or major issues, test blocking leads, and re-run affected members and criteria (`partialRerun: true`) until it passes; stop and report if a round closes nothing or after five rounds. Run authorized external publications only after the review passes and CI is green.

## Boundaries and finish

- **Owner approval required**: irreversible actions (production data, unrecoverable deletes, force-pushing or rewriting shared history) and anything leaving the machine beyond what his go explicitly authorized. Flag out-of-scope security issues first rather than fixing them silently.
- **Yours to manage**: local files, branches, commits, `amend`, `stash`, and cleanup of temporary artifacts once done (leave unrecoverable or pre-existing cleanup for his approval). When done, commit the checked spec and deliver a short French verdict with each criterion's status, key review findings, and what left the machine.
