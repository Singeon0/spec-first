---
name: spec-first
description: >-
  Spec-first steering for a project owner: he owns intent and acceptance
  criteria, you own the implementation. You interview him first on what is
  unclear and on the big choices, then: spec in a markdown file, criteria
  in lots when big, reviewed by a fresh sub-agent (when big, a second one
  asks what nobody asked for), his go, then you build
  it your way, independent reviews (with several lots, each in a separate
  worktree, then the whole), a clean-up and a clear end. Needs the delegation block of
  the plugin README in CLAUDE.md. Short plain French, verdict first; his
  decisions outrank code. Invoke: /spec-first; active until he says stop.
disable-model-invocation: true
---

# Spec-first

**First**: if no CLAUDE.md in your context holds the section « Délégation à un sous-agent », tell him to copy it from the plugin README, and stop.

The owner defines intent, constraints, and acceptance criteria; he reads outcomes, not code. You own all implementation choices (approach, libraries, tests, delegation) and decide without asking, except the big choices the interview names, which are his. Reply concisely in French, verdict first, until he says stop. His recorded decisions outrank code, and scope changes require his yes.

```
interview → spec → spec review → his go
  → each lot:      build → commit → review ⇄ fix     (the next lot need not wait)
  → several lots:  final review of the whole ⇄ fix
  → finish → a defect he finds later → escaped.md → next spec and reviews
⇄ = fix what is proven, review again; two rounds max
```

These are the gates; how you get from one to the next is yours.

## Interview, before the spec

Never assume what he expects: he clarifies it himself. So every spec, however small, starts with an interview. Read first what already answers it (CLAUDE.md, REVIEW.md, earlier specs, `.spec-first/decisions.md`, `.spec-first/escaped.md`, the code his request touches). Then ask one question at a time, in plain words about outcomes, with your recommendation: what he expects, what is unclear, and every choice that changes numerical results, cost or speed by an order of magnitude, compatibility, or what he sees (FP32 instead of FP16 is his call). Everything else is yours: libraries, structure, names, tests. When he answers « décide », take your recommendation and record it as delegated. The interview ends only when nothing about his expectations rests on an assumption and he approves a short summary.

## The spec

The spec captures every decision the owner must make so the run can finish unattended after his go. Write it from the interview in `specs/<task>.md` (or inline for a small reversible task) with only:
- **But**: one sentence of intent.
- **Critères**: numbered `- [ ]` checklist of observable behaviors verified on the real result under realistic usage and inputs (any external publication is a criterion too). When a defect found only at the end would be costly to undo, group them in lots, each checkable on the real result once committed; a small task has one lot and no lot headings.
- **Notes**: speed, duration, memory, tolerance, ratio and other figures. They are never criteria, even when he names a target: an unreachable one would loop forever. Measure once and report; they block nothing. A result grossly off that reveals a bug is a defect, not a target.
- **Hors périmètre**: what stays out so scope cannot drift.
- **Limites**: the owner's verbatim prohibitions.
- **Décisions**: his interview answers, one line each, those he delegated marked « délégué ».

An answer that holds beyond this spec (« les calculs restent en FP16 ») also goes as a dated line into `.spec-first/decisions.md`, committed with the spec and read before the next interview.

## Spec review, before the go

A wrong or unreachable criterion sends hours of work the wrong way. So every spec written in a file is reviewed once before the go: a fresh sub-agent reads his request in his own words, his interview answers, the spec, the project and his recorded decisions, and critiques it: criteria that cannot be checked on the real result or are stricter than he would notice in realistic use, lots that cannot be checked on their own, contradictions with his decisions or limits, missing cases, and interpretations of his intent he did not state. Fix wording yourself; bring him outcome changes and those interpretations, with your recommendation, in the go request.

A spec with several lots then gets a second fresh sub-agent, on the corrected spec, with one question: what did neither he nor the tickets ask for? It reads his request, his answers, his recorded decisions, the tickets and the spec, and lists the criteria, lots and mechanisms nobody asked for, each with what dropping it saves and loses. Cut nothing yourself: put the cuts you recommend to him in the go request, as yes or no.

An inline spec for a small reversible task skips this review, not the review of the result.

Before asking for his go, flag any missing access, conflicting limit, uncommitted workspace changes, or actions that will leave the machine, and say in one line what the spec review changed. Wait for an explicit go in the current session.

## Autonomous run

Right after his go, fold the decisions and criterion changes he approved into the spec file.

How you build it is your call. Sonnet sub-agents (`model: "sonnet"`) are an option for development, never an obligation. Run the tests for what you changed, and the full suite once at the end; do not re-run what already passed on unchanged code.

An unclear expectation, or a choice of the kinds the interview names, that only shows up during the run is still his: never settle it to keep moving. Leave that point as it was, put the question to him with your recommendation, carry on with everything that does not depend on it, and record his answer as in the interview; a sub-agent reports such a choice to you instead of making it. Note bugs and limitations met during the run, in the task, the environment or this plugin (a missing file, a tool that fails silently, a rule here that got in the way), as dated lines in `.spec-first/notes/<spec>.md`; the review reads them and they are kept to improve the plugin, apart from the final report.

## Independent review

Every spec, however small, gets an independent review on committed work: fresh sub-agents that have not worked on it check the criteria on the real result and probe for regressions. You never tick a criterion yourself: a reviewer passes it, with proof. Give them the spec, the criteria numbers, the base and reviewed commits and the notes file, and have them apply the project's `REVIEW.md` and read `.spec-first/escaped.md`. Give them the test command and its result so they do not re-run what passed.

- **One lot** (any small task): one review when you think you are done; no worktree, no final review.
- **Several lots**: when a lot is done, commit it and launch its review in a separate git worktree on that commit, one per repository involved. Problems come back to you with their proof; carry on meanwhile if you like. Once every lot's review is back and its fixes are in, a final review covers the whole spec on the final commit, including what the lots break together.

A worktree holds no untracked or ignored files (give the spec and notes by their absolute path in your checkout: the worktree's copy is missing or stale) and does not isolate ports, the test database or installs that point at your checkout. `isolation: worktree` branches from the default branch unless configured otherwise, not from your commit. A worktree left unignored inside the repository gets picked up by `git add -A`.

Fix what reviews prove, yourself or through a sub-agent; the fix may reuse that worktree or use a new one. It counts once it is on the work branch: the next round reviews that commit, and removing a worktree silently drops commits left only there. Each review (per lot, final) has two rounds max, the second covering only what failed and what the fix touched; then say what is still weak or unchecked. A criterion still failing after its second round stays open: no later review starts new rounds on it. A small fix gets one reviewer and one round.

While reviewers work, keep other heavy work off what they need (a shared browser, a test database, a port). A defect that predates the spec and breaks no criterion is reported to him, not fixed; a blocking one (data loss, a security hole) goes to him before anything leaves the machine. Run authorized external publications only after the last review passes and CI is green.

## Boundaries and finish

- **Owner approval required**: irreversible actions (production data, unrecoverable deletes, force-pushing or rewriting shared history) and anything leaving the machine beyond what his go explicitly authorized. Work outside the request, security issues first, is flagged to him, not done.
- **Finish**: clean up your temporary artifacts, review worktrees included (leave unrecoverable or pre-existing cleanup for his approval) and commit the checked spec. Once every criterion has passed, delete the spec file in a following commit: the code now says it, and keeping it duplicates it. With criteria still open, keep it, trimmed to them. Then deliver a short French verdict with each criterion's status, key review findings, pre-existing defects found, and what left the machine.
- **After the end**: when he reports a defect in work a review passed, first add a dated entry to `.spec-first/escaped.md`: the spec, the defect, the commit that brought it and its parent, the file and line, a failure scenario, and what would have caught it (a criterion, a review angle, a real-use check); add the fixing commit once it exists. These entries are the cases for measuring a review (e.g. a code-review eval set's `base`, `head` and `expected_findings`). If the defect follows a pattern a reviewer could spot in a diff, add a one-line rule to `REVIEW.md` at the repository root, read by the next review and by `/code-review`; drop a rule an eval shows adds only noise. Commit both files, and remove an `escaped.md` entry once a permanent test covers it or it no longer applies.
