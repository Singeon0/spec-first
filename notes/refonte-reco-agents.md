# Recommandations des cinq agents (workflow wf_3c2cfb38-b93, 26/11/2026)

Sortie brute, en anglais, non vérifiée sauf mention dans refonte-2026-11-26.md.

## Économie des tests et des vérifications (opus medium)

Today the plugin asks agents in prompts to reuse test results, so nothing enforces it. My bet is to make reuse a property of the command itself. Every suite run goes through one plugin script, `.spec-first/bin/suite`. It is keyed by the git tree hash plus the command, keeps the result and log in a shared ledger, makes a second agent join a run already in progress, and gives a bounded wait. Then heavy criteria, Already-up-to-date merges, resumes and critic panels each pay for a suite once per tree.

### 1. One suite script with a ledger keyed by the tree hash
- confidence: high · decision: none (puts the SKILL L264 rule « never the same suite twice on one commit » into code; compatible with D18)
- problem: Eight prompts ask agents to run the quick or full suite themselves, and reuse depends on agents reading a log by name. Identical trees get tested again: in A, 17 Already-up-to-date merges each ran the full quick suite (about 65 min), and in A's light check two testers queued behind one suite. In B, 39 full-suite runs took 454 machine-minutes.
- evidence: run.js:535 suiteCommand, :909 developer, :1018 critic panel, :1124 fusion, :1383/:1449 light check, :1414 light repair; review.js:185, :507 tester 1, :657 after each repair, :724 repair developer. Session A resume (≈65 min), light check 52 min; session B 39 runs / 454 min.
- change: The workflow writes `<ROOT>/.spec-first/bin/suite <quick|full>`. It computes `git rev-parse HEAD^{tree}` (refusing a dirty tree) plus a hash of the command. If `.spec-first/ledger/<tree>-<cmd>.log` already ends in `EXIT 0`, it prints that log and exits. If another agent holds the lock on that key (mkdir lock), it waits for that run. Otherwise it runs the suite and records the exit code and duration. All the prompts listed above call this script instead of the raw command, and suiteCommand in run.js:535 and review.js:185 becomes this call. Failures are never cached as a pass, only recorded with their log.
- gain: A: about 65 min at resume, plus the queue behind the exclusive checkout during the light check (part of its 52 min), measured. B: the critic-runner re-run of the developer's commit, estimated at 1 run per standard round (≈15 min each at the end of B).
- risk: A suite that depends on the environment (GEMINI key, ports, data outside git) could pass on a stale cache. The key must include setupCommand, subdir and a hash of untracked .env files, so a changed environment means a new key.
- for the owner: The same tests are never run twice on the same code, so the long waits behind a test run that already passed disappear.

### 2. Heavy-suite criteria proven once, read by every later role
- confidence: high · decision: D13 (applies its « e2e once » to every profile)
- problem: A criterion like « the e2e passes » is re-proven by each role. In A, group 4's developer ran the heavy suites three times (67 min), its fusion ran them again (30 min) and the light-check tester ran them again (39 min plus a rerun after the 10-minute limit). That contradicts D13 (« CI et tests e2e une seule fois, à la fin »).
- evidence: Session A group 4: 67 + 30 + 39 min; light check 52 min instead of ≈8. run.js:909 and :1124 do not distinguish heavy criteria; D13.
- change: A new run arg, `heavy: { [id]: command }` (the SKILL fills it from criteria that name a suite). The developer runs that command once, through `suite`, at its last commit. The fusion never runs it. The critic or light-check tester judges it from the ledger entry for the integration tree, re-running only when that tree has no entry. In the review, tester 1's full suite (review.js:507) counts as the proof, and the light check passes heavy criteria to the review as « non vérifié ». Prompts at run.js:909, :1124 and :595 gain one line each.
- gain: A: about 70 machine-minutes for one heavy group (measured: 136 min spent against ≈2 × 15 needed) and about 40 min of wall clock in the light check (measured).
- risk: A regression from a later merge would show up only in the review. The review's full suite catches it, but later than today.
- for the owner: The long end-to-end tests run once per state of the code instead of three or four times, so a group that needs them no longer stalls the whole run for an hour.

### 3. Replays capped and run in parallel, full suite overlapped with them
- confidence: high · decision: D19 (keeps « scripts first », adds a time cap and parallel runs)
- problem: In B, re-judgement 2 took 125 min for one defect. Tester 1 replays every criterion's script one after another (criterion 3's script was a whole prepush, 23 min), then runs the full suite. In A, tester 1 spent 45 min in wait loops on serial replays and 15 min on the full e2e.
- evidence: review.js:640 (tester 1 replays every criterion without an open finding), :643–653, :657 (full suite after every round); :508 and :478 set no limit on what a script may run. Sessions A (45 + 15 min) and B (125 min, 23-min script).
- change: Rules at review.js:478 and :508: a replay script runs under 120 s and never calls testCommand, quickTestCommand or prepush (that proof is the ledger). replayOf rejects such a script by grepping for those commands. At :648, the tester starts the full suite in the background first (via `suite full`), then runs all scripts at once (`ls replay/*.sh \| xargs -P 6 -I{} timeout 120 {} url`). Then it checks live only what failed, and reads the suite at the end.
- gain: B re-judgement 2: from 125 min to about the suite's length (15–41 min), estimated. A re-judgement: about 32 → 18 min, estimated.
- risk: A defect that only shows in a slow scenario cannot fit in a 120 s script. Its proof then says why, and it is replayed live, as D19 already allows for criteria without a script.
- for the owner: Checking a repair takes about as long as one test run, instead of two hours of replays one after another.

### 4. The quick suite measured at every launch and kept under a time budget
- confidence: medium · decision: D18 (from « checked once » to « re-measured at each launch »)
- problem: In B, quickTestCommand was « make test », which grew from 32 s to 15.5 min during the session. pytest-xdist was installed on a 12-core machine but never used. SKILL L273 checks parallel running only once, before the go, so nothing re-chose the command at a relaunch.
- evidence: Session B: 33 tests / 32 s → 361 tests / 15.5 min, developers 18 runs / 158 min, fusions 10 / 70 min; SKILL.md L273; D18.
- change: The `suite` script writes the duration to the ledger. Before every run or review launch, the SKILL reads the last quick duration. Over 3 min: switch to the parallel form already allowed by D18 (`-n cores÷maxGroups`, checked once to give the same outcome). Still over 3 min: split it into the touched tests plus a smoke file, and push the rest to the lot's single pre-fusion run (R2). The go message and the run report show the duration (« batterie rapide : 4 min »).
- gain: B: 454 machine-min of suite; with -n 2–3 per copy an estimated 2–3× faster, about 150–250 machine-min (estimate).
- risk: A parallel run can expose order-dependent tests. The once-per-launch equality check keeps the suite in series in that case.
- for the owner: The « quick » tests stay quick as the app grows, and you see their duration in each go message.

### 5. One bounded wait command replacing the hand-written sleep loops
- confidence: medium · decision: none
- problem: Agents in B slept in blocks of 420–570 s and hit the REPL 10-minute limit twice. A light-check tester in A re-ran a heavy suite after hitting the same limit. Each agent rewrites its own `until … sleep` loop.
- evidence: run.js:549 and review.js:239 (hand-written timeout 300 loop); sessions A (39-min tester, one rerun) and B.
- change: `suite wait <key>` blocks for at most 280 s, prints the log's last lines and either EXIT or « still running, pid alive ». The rules at run.js:549 and review.js:239 name it as the only way to wait for a suite. A suite whose process is gone without an EXIT line is reported, never silently rerun.
- gain: A: about 13 min (one heavy rerun avoided), measured; B: unknown share of the 420–570 s sleep blocks, estimate.
- risk: It is low risk: this is only a wait helper.
- for the owner: Agents stop losing a whole test run because a wait hit a tool limit.

### Challenges
- **R4 « full suite once, after the last repair »** — review.js cannot know which round is the last until the re-judgement finds nothing new, so the rule as written cannot be enforced. The suite after each repair should stay, but run through the ledger and overlap the replays (rec. 3). Round wall time then becomes the longer of the two instead of their sum.
- **R2 ledger « command + commit »** — The key should be the tree hash, not the commit. A merge commit that adds nothing, a resumed copy on a new random branch, or the integration copy after a no-op fusion all have new commits but the same tree. A commit key would have missed the 65 min of A's resume. It also must not rely on agents reading the ledger: the suite script has to do the lookup itself.
- **R6 publisher re-runs nothing local** — The local gate in A is the project's pre-push hook, and HOOK_RULE (run.js:556) forbids --no-verify. The ledger cannot skip it. The publisher must instead not push at all when `git ls-remote` already shows that commit (review.js:415 currently says « push again »), so the hook never fires.
- **Rule of thumb « files a test cannot reach »** — I would not cache across tree changes limited to « unreachable » files (docs, spec). A wrong exclusion list turns into a false pass without anyone noticing. The rare doc-only commits are cheaper to retest than that risk.

### Unknowns
- How many of B's 39 full-suite runs were on an identical tree. Grouping the agents' runs by tree hash from the subagent jsonl would settle the ledger's gain for B.
- Whether `git push` of a commit the remote already has still runs the pre-push hook on the VM's git version. A one-off test on a local repo settles R6's mechanism.
- The cost of setupCommand/PREPARE in each new copy (run.js:519, review.js:503, :655), never measured. Summing its command times in the agents.json digest would show whether a prepared copy should be reused.
- Whether xdist gives the same outcome on studio's browser-driven tests. Running the quick suite once in series and once with -n 2 would settle it.

## Profil rapide en Opus high minimum (opus medium)

Today « rapide » means two things: a cheaper model, and less judging during the run. Session B shows the model was not what made it slow. Agents spent 83 % of their time in commands during run 3 (341 of 412 agent-minutes) and 71 % during the review (534 of 752). Moving « rapide » to Opus high therefore costs little wall-clock time. What can make it faster is having less judging during the run: no critics, no light check, and the review as the only judge. That review keeps its full strength.

### 1. One role table: Opus everywhere, high floor, ladder high→xhigh→xhigh
- confidence: high · decision: D1, D2, D13 (Haiku and Sonnet removed, simples removed), D18 (the hub 'start at high' rule becomes moot: see next)
- problem: Model and effort settings are spread over 8 places. « rapide » uses Sonnet and Haiku (forbidden now). In standard, developers start at medium (run.js:24), helpers run at medium (run.js:29, review.js:25), the light-check repair starts at medium (run.js:1400) and publication round 1 is medium (review.js:817). Under the new floor, « rapide » would end up more expensive than standard.
- evidence: run.js:24-29 (DEV_EFFORTS, DEV_MODEL, SIMPLE_MODEL, CRITIC, FUSION, HELPER), run.js:916 (Haiku for simples), review.js:21-25 (M, REVIEWER xhigh, MERGER high, REPAIR xhigh, HELPER), review.js:817. Session B: commands were 83 % of agent time in run 3 and 71 % in the review (agents.json), so the model affects at most 17-29 % of agent time. A copy helper takes 0.1 min, so raising it to high is free. Only 1 of 13 groups in run 3 needed a second round.
- change: Remove the RAPIDE model switch: M, DEV_MODEL and FUSION are always opus, and SIMPLE_MODEL and the `simples` arg go (run.js:26,173-176,916). DEV_EFFORTS becomes ['high','xhigh','xhigh']. The rounds stay as feedback loops with triage; only their effort changes. HELPER becomes opus high in both files. Publication becomes high→xhigh→xhigh. Critics, fusion and the merger stay high. Reviewers, testers and the review repair stay xhigh. Apply the same floor to standard. In SKILL L133 and L224-236, the go line no longer names a model, only what gets skipped.
- gain: Close to 0 min of wall-clock time either way (estimate). The point is to obey the rule while costing at most a few minutes per session. The risk of a medium first round that a critic rejects is gone.
- risk: More tokens per session. The go request's token estimate must go up and a usage limit can stop a run sooner. Opus per-turn latency compared with Sonnet was not measured.
- for the owner: Every agent is Opus, at high or above. The two profiles now differ only in how much checking happens during the run, never in the model.

### 2. « rapide »: no judging during the run, the review is the only judge
- confidence: high · decision: D14 (« jamais finalCheck: false » no longer holds for « rapide »), D13 (kept: no critics), D15 unchanged
- problem: In « rapide », a light check runs on every run except the last. It judges every one of the run's own criteria (run.js:1323), which makes it heavier than in standard. In session A it took 52 min instead of about 8, while holding the main checkout lock. The review then judges all of these criteria again anyway (D15).
- evidence: run.js:1322-1323 (« rapide » puts ownIds in finalIds), run.js:1506-1509 (finalCheck false → 'unverified', judged by the review), review.js:453 (testers cover every criterion). Session A: light check 52 min, one tester 39 min. Session B run 3 had no check and no critics and still took 236 min, with 83 % of agent time in commands.
- change: In « rapide », run.js forces CHECK='none' on every run, not only the last. Criteria come back « non vérifié » and the review judges them all. No critics (unchanged, run.js:974). The developer's self-check must cite the command and its output (unchanged). The fusion stays: Opus high, conflicts resolved, the tests of the lot run once (R2). Standard keeps its 3 critics per lot and the light check. Never dropped in either profile: the full panel of 6 reviewers and 2 live testers at xhigh, the 3 xhigh repair rounds, replay scripts, the full suite once after the last repair, and the publication tester.
- gain: Measured: 52 min in session A (one light check). Estimate: 15-40 min on a chain of 4 lots, from critics that no longer sit on the critical path (session B run 1: critics took 18 of the socle's 46 min).
- risk: A defect is found only at the review, after later lots were built on it. A review repair round cost 134 min in session B. A run that is not the last leaves criteria judged by nobody until the review.
- for the owner: In « rapide », nothing is judged until the final review. The run finishes sooner, but a mistake caught at the review costs one repair round of 30 to 130 minutes.

### 3. The socle and other hub lots start at xhigh; « rapide » keeps one tester critic there
- confidence: medium · decision: D13 (no critics during the run, with one exception), D18 (hubs start at high → xhigh)
- problem: Mistakes in the socle spread to everything built on it. In standard run 1 the socle took 3 developer rounds and 3 critic rounds (46 min) before anything else could start. In « rapide », a socle that passed only its self-check would reveal its mistakes at the review, after every other lot was built on it.
- evidence: Session B run 1: socle round 1 at high took 12 min and was rejected, round 2 at xhigh 6.8 min, round 3 at xhigh 9.6 min. Its critics took 9 + 4 + 5 min. run.js:858-860 (HUB starts at high). Review repair 1 in session B took 134 min.
- change: A lot that at least 2 other lots depend on (DOWNSTREAM ≥ HUB, run.js:858) starts its developer at xhigh in both profiles. In « rapide », that lot alone gets one critic, the tester at Opus high, before its fusion. Every other lot gets none. One critic seat (the tester) instead of three.
- gain: Estimate: 10-20 min on the socle (one round avoided at 7-12 min, plus a critic round at 3-9 min). It also avoids review repairs on mistakes that come from the socle (not measured).
- risk: xhigh is slower per round on easy socles. One critic instead of three can miss a design or maintainability defect, which the review then has to catch.
- for the owner: The foundation that everything rests on is built more carefully and checked once even in « rapide », so a mistake there does not surface only at the end.

### Challenges
- **Belief that « rapide » was fast because of Sonnet and dropping critics** — Session B run 3 used Sonnet with no critics and no light check, yet took 236 min. Of 412 agent-minutes, 341 were commands, most of them full-suite runs inside developer and fusion agents (fusions: 116 min, all of it commands). The real levers are R1 and R2. Changing the model or removing critics alone saves little.
- **Any proposal to cut the review's repair rounds or panel in « rapide »** — The review is the only judge left in the new « rapide », so it must stay whole: D15 (two testers, six reviewers), D17 (three xhigh rounds, after QualiSpectra defect 18 stayed open after two) and rejets.md ('Pas de panel réduit'). The review's 540 min in session B came from serial testers, replays and full suites (R4), not from the number of rounds or the panel size. Today the only « rapide » difference left in the review is the CI start (review.js:413).
- **R1 (lots), as it applies to profiles** — R1 needs a « rapide »-specific rule. With no critics during the run, a whole lot is validated by its developer's self-check alone. In « rapide » the socle/hub lot should keep one critic (recommendation 3). Otherwise a coarse lot with mistakes is merged unseen and every later lot builds on it.

### Unknowns
- How much slower Opus high or xhigh is per turn than Sonnet on the same agent role was not measured. Comparing per-turn latency of opus-high and sonnet-high developers in session A's or B's transcripts (non-command time divided by turns) would settle the real cost of the floor.
- Whether the socle's critic rejections in session B run 1 were real defects that the review would also have found was not read (agent transcripts ae7e9c… and a116c1…). It decides whether the single socle critic in « rapide » pays for itself.
- How many review defects in sessions A and B trace back to criteria that a light check or in-run critic would have caught. This measures the risk of recommendation 2.

## Pilotage, spec et observabilité (opus medium)

My main proposal: before the go, the SKILL works out how the spec's dependency graph will run. Session B's graph was 11 levels deep for 50 criteria, with 1-3 underneath everything, so no number of agents could get below about 11 steps one after another. A run plan shown before the go (levels, critical path, expected time) and a preflight check would have stopped the kills, relaunches and false blocks that cost 3-4 hours in B. A summary written automatically after every run, read from the agents' transcripts, would then replace today's hand digging through transcripts and calibrate the next plan.

### 1. Run plan before the go: graph depth, critical path, expected duration
- confidence: high · decision: D5 (fine cut stays valid for criteria but no longer decides the structure); D16 (the feasibility reviewer computes the graph)
- problem: The owner learns the run's shape only by watching it. In B he killed run 1 after 61 min (the socle alone took 46 min) and run 2 after 29 min to regroup (« autant de fusion et d'agent nous ralentissent »). He made both structural choices after work had started, and the work in flight was lost.
- evidence: Session B: wf_1d3af035 killed at 61 min, wf_57f956a0 killed at 29 min (durationMs). Computed from the args' dependsOn: 11 levels for 50 criteria (widths 3,4,2,9,7,9,5,2,3,4,2). 47 of 50 criteria depend on 1-3. Run 3: 1.25 developers active out of 5 slots, a critical path of 236 min. A: 1.4 of 6 slots.
- change: SKILL §4, go request: after the spec review, the orchestrator computes from dependsOn the number of levels, the width of each level and the longest chain. It then shows two lines: « 11 étages, 4 critères en parallèle en moyenne : au moins ~N h quel que soit le nombre d'agents » and the structure it chose (parallel lots, or serial when the average width is at most 2). It takes the per-level minutes from the project's last summary (rec. 4), or else marks them « estimé ». The owner's go covers the structure as well, so there is no later restart to regroup.
- gain: B: 30-90 min (estimate). The 90 min of killed runs (measured) are the upper bound. Part of that work survived on the integration branch.
- risk: A prediction with no measured history can be wrong by 2x. It must be labelled « estimé » until a summary exists. It adds one line to the go request.
- for the owner: Before saying go, you see how many steps must run one after another and roughly how long the run will take, and you choose then and not halfway through.

### 2. Flatten the graph: a socle that sets contracts, not features
- confidence: medium · decision: D5, D7 (socle still first and in the same run), D16
- problem: The specs make criteria depend on each other's features (17 depends on 14, 16 and 25; 50 on 10 others), which creates chains up to 11 levels deep. Most of these edges are a shared format, screen or API, not real code that has to exist first. Depth multiplies dev, critic and fusion time at every level.
- evidence: B run 1 args, dependsOn: 7 levels hold 5 or more criteria, and the chain G3→G7→G8→G12 in run 3 took 177 min of development plus 59 min of fusion. Run 1, group 1 (socle): 46 min in 3 rounds.
- change: SKILL §4, spec shape, and the « faisabilité et découpage » spec reviewer (D16) check every dependsOn edge. If the dependency is only a contract (a data format, a route, a component's interface, a DB schema), they move it into the socle as an observable criterion, e.g. « le format X est documenté et validé par un test ». The dependent criterion then depends on the socle alone. Only edges where one feature calls the other's behaviour stay. Target: at most 3-4 levels. If a spec cannot get there, the plan (rec. 1) chooses a serial structure.
- gain: B: run 3's critical path 236 → ~120 min (estimate, 4 levels instead of 11 at the per-level cost measured in run 3).
- risk: A bigger socle runs alone at the start (46 min already). A contract that is badly fixed early forces rework in several branches. This does not change the scope, so D5 holds.
- for the owner: The spec describes the shared parts (formats, screens) first, so that most of the rest can be built side by side instead of one piece after another.

### 3. Preflight before each go and each relaunch: time, environment, exclusive
- confidence: high · decision: D12 (checks before the go, extended to each relaunch); D18 (parallel quick suite)
- problem: Three orchestrator argument errors cost hours in B. The quick suite was the whole browser-driven suite and was never re-timed. A shell variable overrode .env. The review declared the Chrome DevTools browser exclusive for all 50 criteria. The SKILL checks access, but not the test cost, environment variables or the exclusive resources at relaunch.
- evidence: B: quickTestCommand « make test » grew from 32 s to 15.5 min, 39 full runs = 454 machine-min. The capped GEMINI_API_KEY cost one wasted round plus the falsely blocked runs for criteria 28/50 (wf_dae54561 44 min, wf_cded0a3c 3 min, wf_43d94480 65 min). Review exclusive covered all 50 ids (wf_df0baa54 args), so testers ran in series: tester 2 waited 78 min.
- change: SKILL §7, a check done before every Workflow call, not once. (a) Time quickTestCommand on the integration branch. Above 2 min → use a subset or xdist `-n cores÷maxGroups` (the existing rule), re-checked at each relaunch. (b) List the variables exported in the shell that also appear in the project's .env or config. A conflict → `env -u` in setupCommand or the test command. (c) Exclusive: a browser driven by the MCP is never a resource. Any list that covers more than half the criteria needs a justification.
- gain: B: ≥78 min measured (review panel), 112 min for the falsely blocked runs (measured upper bound), and part of the 454 machine-min (estimate 60-100 min of wall clock).
- risk: About 1-3 min of checking per launch. Re-timing a long suite costs one run of it, so time it once per commit, using the R2 ledger.
- for the owner: Before each launch, the assistant checks that the quick tests really are quick, that no stray setting overrides the project's, and that the browser is not reserved for nothing.

### 4. Automatic time summary at the end of every run and review
- confidence: high · decision: none
- problem: Finding where the time went took a full analysis session today (dedicated digest scripts). The Workflow has no clock and the journal has no timestamps, so the owner sees only « 236 min » with no breakdown. Nothing can predict the next run either.
- evidence: journal.jsonl holds only launched/started/result events, with no time. Each agent-*.jsonl has per-message timestamps, and tool_use/tool_result pairs give command time. scratchpad/studio/agents.py plus conc.py already compute duration, command time, slot occupancy (1.25 developers on average) and fusion-only time (52 min).
- change: The plugin ships a script, scripts/bilan.py (stdlib only, the logic of agents.py and conc.py). After every run or review, the orchestrator runs it on <session>/subagents/workflows/wf_<runId>. It produces a per-phase and per-agent table: queue wait (ready = end of its dependencies' fusion, computed from dependsOn), model time vs command time, suites run (matching quickTestCommand/testCommand) and their minutes, occupied slots over time, and the critical path. It writes the result to .spec-first/bilans/<specId>.json, and the owner gets 3 plain lines in the report.
- gain: No direct minutes. It removes the transcript archaeology, about 1 h of analysis per session (estimate). It supplies the per-level cost that rec. 1 needs.
- risk: It depends on the transcript layout, which is not a public API: if that layout changes, the script breaks. Transcripts can contain the owner's email, so the script outputs numbers and labels only.
- for the owner: At the end of each run you get three lines saying where the time went (waiting, tests, development) and what slowed things down most, without anyone digging.

### 5. One rule for every relaunch: say what it costs before stopping work
- confidence: medium · decision: D18 (no restart for a setting, extended to regrouping)
- problem: The orchestrator stops and relaunches runs without measuring what is lost. A resume replayed 17 already-merged groups (≈65 min) in A. In B there were 3 TaskStops and 7 workflow launches for one spec.
- evidence: A: « 8 of the journal's 53 saved results served from cache », ≈65 min before any new work. B: 3 TaskStop and 7 Workflow calls in the orchestrator transcript (754 turns, 598k output tokens, 3 compactions).
- change: SKILL §7. Before any TaskStop or relaunch, the orchestrator reads the journal and git log of the integration branch. It counts the groups already merged and the agents in flight, and tells the owner in one line what will be redone. If merged groups would be redone, it relaunches with integrationBranch and recheck (the existing fallback) and never uses resumeFromRunId. When the change only concerns the next run, it applies it there and does not restart (D18 already says so for settings; extend it to regrouping).
- gain: A: up to ~65 min measured. B: part of the 29 min of the killed run 2 (estimate).
- risk: It overlaps R5, which fixes the cause in run.js. Until R5 ships, this rule is the stopgap: integrationBranch moves merged criteria into recheck, which a light check still re-judges.
- for the owner: Before stopping a run to change something, the assistant tells you what would be redone, and avoids redoing what is already merged.

### Challenges
- **R1 (lots cut by dependencies AND files touched)** — D18 (24/11/2026) explicitly rejects « groupes formés par fichiers touchés : D6 reste ». Cutting lots by files touched reopens a recorded decision and needs the owner's explicit yes. Cutting by the dependency graph alone (a chain = one lot) does not conflict with D18. It also benefits more from flattening the graph first (rec. 2): with 11 levels, B's « lots » would just be one long serial chain.
- **R1, the owner's impression that a single agent would have been faster** — The data supports it only for deep graphs. With levels of 4-9 parallel criteria (B levels 4-6), a single developer would take ~3x longer on those levels. Decide from the measured graph shape (rec. 1), not as a rule for every spec.
- **R4 (browser not exclusive)** — Fixing review.js is not enough. The error came from the orchestrator's args (the browser listed for all 50 ids), and the SKILL does not say that the MCP browser is never a resource. The SKILL needs that line too (rec. 3c), or a future project with a really exclusive device will copy the pattern.
- **Evidence: « Nothing made the orchestrator choose quickTestCommand again at a relaunch »** — SKILL §7 does say « ideally under a minute » and requires checking xdist once before the go. The gap is that this check happens once, while the suite grew 30x during the session. The fix is to re-time at each relaunch, not a new rule.

### Unknowns
- Session A's dependency graph depth: not measured (VM out of reach). Computing levels from its run args would show whether the 11-level shape is typical or specific to B.
- How much of the orchestrator's 1 848 turns (A) and 754 turns (B: 289 Bash, 98 Poll) comes from the SKILL's 57 KB size versus from waiting and checking. A per-turn categorization of A's transcript would settle whether splitting the SKILL is worth the bench risk (acquis).
- Whether contract-first socles (rec. 2) really cut depth: re-derive B's dependsOn with contract edges moved into the socle (a paper exercise on the spec, no run) and count the levels left.
- The per-level cost in the Opus high profile the owner now wants: B's run 3 numbers are from Sonnet developers without critics. The first summary of an Opus run gives the real figure.

## Revue : parallélisme navigateur (opus medium)

The bet: the browser was never the slow part. One Chrome DevTools MCP server can serve several agents at once. Since server version 1.12 its tools run in parallel, each call is addressed to a pageId, and each named isolatedContext is a separate, isolated set of pages. What made session B slow was the lock it was given, plus testers waiting on suites and replays. So: one live tester per block of about 8 criteria (6 for 50 criteria), each with its own app instance and its own isolated window, all at the same time. A separate agent runs the suite. Replays are capped and run in parallel by the tester that owns them.

### 1. Six testers at once, own window and app, browser never locked
- confidence: high · decision: D15 (« toujours deux testeurs » becomes « au moins deux, un par tranche d'environ 8 critères, jusqu'à six, en parallèle, chacun sa fenêtre isolée et son instance ») and D19 (« même panel »). rejets 1.9.0 refused fewer testers to save money; this adds testers.
- problem: In session B the panel took 169 min because tester 1 (90 min) and tester 2 (78 min) ran one after the other. The review args declared the MCP browser exclusive for all 50 criteria. The 1.12.0 code fixes the panel at 2 testers and hands out criteria round-robin, so each tester has to set up every area of the app. The browser server can take many agents at once.
- evidence: wf_df0baa54-06c args: exclusive 'navigateur du serveur MCP chrome-devtools' covering criteria 1–50. The testers start at 00:57 and 02:27, and after repair 1 at 06:23 and 07:15, so both phases ran in series. review.js:85 turns the list into a lock, :90 sets N_TESTERS=min(n,2), :453 hands out criteria with k%N. SKILL.md L280 gives 'a browser profile' as an example of an exclusive resource. MCP docs: pageIdRouting is on by default 'for concurrent agent sessions'; page tools are concurrency 'page'; 1.12.0 'parallel tool execution'; only performance_start_trace is 'exclusive' (one trace at a time).
- change: review.js:89-90: N_TESTERS = clamp(ceil(n/8), 2, 6). Line 453: contiguous blocks, or blocks the orchestrator passes as `journeys` (criteria that share a page or a 'S'appuie sur' chain go together). Line 85: drop any resource that covers every criterion and names the browser or Chrome, and log why. SKILL L280/L297: the Chrome DevTools browser is never `exclusive`. BROWSER_RULE (review.js:248): a trace refused because another one is running → wait 60 s and retry, never a lock. Each tester keeps its own ports (portRule) and its own isolatedContext.
- gain: Panel 169 → about 55–65 min (estimate). The 6 reviewers already run in parallel; the slowest took 61 min (measured), so it becomes the limit once testers take about 30–35 min each (estimate: tester 1 spent 19.7 min of model time on 25 criteria).
- risk: More app instances at once (6 studio servers plus fake LLMs on 12 cores). Two performance traces cannot overlap. A journey that crosses two blocks gets less coverage; the rule 'you may cross them' (review.js:500) stays. Not yet run with 6 agents on one browser.
- for the owner: The testers check your app at the same time, each in its own Chrome window on its own copy of the app, instead of one after another: the test phase of a 50-criteria review should drop from about 3 hours to about 1 hour.

### 2. Testers never wait on the suite or on long replays
- confidence: high · decision: D19 (replay scripts: add a duration limit and parallel runs); partly SKILL L297, already behind R4.
- problem: Most of a tester's time is waiting, not browsing. Tester 1 (90 min) spent 21 min in sleep loops, about 18 min writing and running replays, and only about 4 min of wall time in calls that drove the browser. One replay script was a whole prepush run (23 min). Tester 1 also ran the suite in the background and then waited on it.
- evidence: Measured in this session from agent-a90953b8 and agent-a5200e6d: model time 19.7 and 19.1 min; sleep 18.5+ and 22.8+ min; replay calls 13.6 min (14 calls); browser-labelled REPL calls ≈ 4 and 8 min. After repair 2, tester 2 (agent-ac72ad1b) took 125 min, of which 92 min were sleep and 15.6 min suite. The code that sets this up: review.js:507 (tester 1 runs the suite), :182 (REPLAY_RULE has no duration limit), :657 (suite after every repair).
- change: A separate suite agent (Opus high) starts with the panel: it runs testCommand into SUITE_LOG and returns the failures. Testers and reviewers only read the log and never wait for it (remove line 507 from the tester). REPLAY_RULE (:182): a replay finishes in under 90 s against an instance already running; one that would need the suite or a build is not a replay, and the verdict cites SUITE_LOG instead. After a repair, each tester runs its block's scripts together (`ls replay/c*.sh | xargs -P 8 -I{} timeout 120 {} URL`). The suite runs once, after the last repair.
- gain: About 20 min less per tester in the panel and 30–90 min less per re-judgement (estimate, from the sleep and suite minutes measured above).
- risk: A behaviour that only a long end-to-end flow shows is caught by the suite agent, not by a replay, so a failure points to a test rather than a criterion. The suite agent's log still has to be read before the verdict.
- for the owner: The testers spend their time trying your app rather than waiting for the test suite: same checks, roughly a third less time per tester.

### 3. Re-judge in parallel by the tester that owns each block
- confidence: medium · decision: D15 and D19 (who replays after a repair); D17 untouched.
- problem: After a repair, the first tester alone replays every criterion that belongs to a tester with nothing to re-judge (review.js:637-640). Tester-held locks then ran the re-judgements in series. One lead took 21.7 min for a single tester. Re-judgements took 66 + 125 = 191 min.
- evidence: review.js:637-640 (firstTester takes 'sharing'), :661 (locks), :573-588 (one tester for all leads). Session B: after repair 1, tester 1 took 51.8 min (30.3 sleep, a 10-min sequential loop over c47/c43/c49/c3), then tester 2 took 14.3 min starting at 07:15. After repair 2: 125.4 min for one defect. Leads: 21.7 min for 1 lead (agent-a7a439ca).
- change: rejudge(): launch the tester of each block whose block has an open finding, a script that now fails, or a file the repair touched (the `git log --stat` reach already at :653). Each handles only its own block, all in parallel, each in its own isolatedContext named after the round. Drop the firstTester hand-off. Leads (:573) go in parallel to the testers that own those criteria, reusing the launch recipe in HARNESS.
- gain: Re-judgement 191 → about 40–50 min for two rounds: about 15 min per round plus one final suite of about 15–25 min (estimate). Leads 21.7 → about 10 min (estimate).
- risk: More agents start after each repair, each starting its own app instance. A regression in a block no one launches is caught only by the scripts and the final suite. That is unchanged from today, but it is now the only guard.
- for the owner: After each repair, checking the repair takes minutes instead of one to two hours, because each tester rechecks only its own share, all at the same time.

### Challenges
- **R3 « testers each on their own instance »** — Each tester needs its own app instance and its own isolatedContext, not its own browser. One MCP server per Claude Code session serves every subagent, and launching a separate Chrome per agent would need a separate MCP server per agent, which a workflow cannot do. Several agents on one browser is the case the server is built for (pageIdRouting on by default).
- **Owner's direction « more Chrome DevTools parallelism »** — The browser itself costs little. Calls that drove it took about 4–8 min of a tester's 80–90 min (measured). The gain comes from removing the lock and the suite and replay waits, and from adding testers. More tabs per agent would add almost nothing.
- **R4 « replays in parallel and capped »** — R4 does not say who runs them. As long as review.js:640 hands every other tester's criteria to the first tester, capping alone still leaves one agent replaying about 40 criteria. The replays must move to the owning testers (rec 3).
- **Evidence « the six reviewers 8–22 / 14–61 min »** — Once testers run in parallel, the slowest reviewer becomes the limit on the panel. The performance reviewer took 60.8 min, of which 20.7 were sleep (measured). Another angle should take on reviewers waiting for measurements, or the panel stays at about 60 min.

### Unknowns
- Not tested: 6 agents driving one browser at once. Session B's testers always held the lock, so they never overlapped. Whether session A's two 1.12.0 testers overlapped is unknown (the VM was not opened). One focus-review run with 3 testers would show it.
- Whether each isolatedContext opens its own foreground window, or a background tab where Chrome slows down timers and animation. Opening one page with isolatedContext in a throwaway context and checking document.visibilityState would settle it (not done: no browser driven here).
- The ~8 criteria per tester and the cap of 6 are estimates. Tester time per criterion depends on start-up cost per tester (≈ 16 min of 'other' time for tester 1, part of it fixed). Timing the panel at 3 and at 6 testers on one spec would settle it.
- How much memory and CPU 6 app instances plus 6 browser contexts take on the owner's 12-core machine.
- The review's 'rapide' profile ran the testers on Sonnet xhigh (review.js REVIEWER uses M). The owner's Opus-only direction changes model time per tester; that was not measured.

## Architecture du run de développement (opus medium)

Parallelism is capped by the dependency chain, not by the number of slots. In run 3, total developer time was 296 min and the longest chain was 177 min, so the best possible speedup was 1.67×. 5–6 slots buy nothing, while one-at-a-time fusions on the path cost 59 min there and about 200 min in session A. I bet on 2–3 lanes, one per dependency chain. Each criterion is a short Opus developer call in the lane's own copy, critics judge behind it, and validated commits land immediately without re-running the suite. Run state lives in git.

### 1. Lanes with immediate landing instead of groups plus a fusion queue
- confidence: medium · decision: D5 (small, many groups → one criterion per call inside a few lanes), D18 (batched fusions and hub priority become obsolete); D6 kept (shared files allowed, conflicts resolved at landing)
- problem: Today wall clock ≈ longest chain of (develop + judge + wait in queue + fusion), and each fusion re-runs the quick suite one at a time. Session B run 3: 59 of 236 min were fusions on the chain, and fusions grew from 4 to 20 min. Session A: 52 fusions, 200 min, one at a time, plus a 29-min queue that delayed the chain from group 1.
- evidence: run.js:1065-1093 (one fusion at a time, FUSE_BATCH 4), run.js:1124 (quickTestCommand in every fusion), run.js:1197 (MAX_GROUPS workers); agents.json run 3: fusion durations 3.9/6.2/4.0/15.6/6.8/9.2/9.4/12.9/13.6/14.6/19.7 min; Σdev 296 vs chain G3→G7→G8→G12 177; average activity 1.25 of 5 and 1.4 of 6 developers
- change: run.js: replace runGroup/worker/pumpFusions with lanes. The SKILL cuts lanes from dependsOn: each longest chain is one lane, in order. Width = ceil(Σestimate ÷ chain) ≤ 3; maxGroups no longer sets it. A lane keeps one copy (workspaceRule's `where` branch, run.js:819). It makes one developer agent() per criterion, which starts with `git merge <integration>` so it gets other lanes' work. A small Opus-high landing agent under lock 'integration' does `git merge --ff-only <validated sha>`. If that fails, it does a normal merge and runs only the tests of the files in conflict, never the quick suite. The quick suite runs once on the final integration branch (light check). Retire FUSE_BATCH and the DOWNSTREAM priority.
- gain: Session B run 3: about 236 → about 200 min with today's tests (−36, estimate); about 95–110 min if R2 also cuts developers' suite runs (139 of the chain's 177 min were commands, measured). Session A: 200 min of one-at-a-time fusion → about 52×1 min of landings (−150 min of queue, estimate).
- risk: Interactions between lanes are tested only when a lane merges the integration branch at the start of its next criterion, and at the light check, not at every landing. A lane that pulls a broken commit from another lane gets stuck. The DEPENDS blocker must name the lane. Session B run 3 still has cross-lane dependencies: G6 needs G3, G10 needs G1 and G9, G12 needs G1, G2 and G8.
- for the owner: Instead of 13 to 47 small groups waiting in line to be merged one by one, 2 or 3 developers each follow one chain of the spec, and every finished criterion goes into the common branch in about a minute without re-running all the tests.

### 2. Critics judge behind the developer, on a snapshot of each commit
- confidence: medium · decision: D13 (rapide without critics → rapide keeps D3 critics, behind the developer); D3 kept
- problem: Critics block their group: the developer waits for the panel before the next round, and dependent groups wait for both. Session B run 1: the socle took 46 min, 17 of them waiting for critics on the chain (9.0+3.6+4.7), before anything else could start. Without critics (current rapide), the guarantee drops instead.
- evidence: run.js:1019 (await judgeSeats inside the round loop); agents.json run 1 group 1: dev 12.0/6.8/9.6 min, critics max 9.0/3.6/4.7 min, fusion 0.6; D13 (no critics in rapide)
- change: run.js: after developer call k commits criterion k at sha_k, the script does not await its panel. It launches the 3 critics (Opus high, D3) on a detached snapshot (`git worktree add --detach <sha_k>` + PREPARE, made by the tester critic). The lane goes straight on to criterion k+1. A rejection puts a rework call (effort one tier up, D2) at the front of that lane; only the critics that rejected re-judge it (recheckSeats unchanged). The landing agent lands the longest validated prefix of the lane, so a criterion is never landed unjudged. The owner's new rapide becomes the same structure, Opus high everywhere, with critics behind, at almost no wall-clock cost.
- gain: Per criterion, about 3–9 min of critic time comes off the chain (measured per panel, run 1). On the session B socle, about 17 of 46 min (estimate: only the last panel of a lane remains on the path).
- risk: A rejected criterion k can make the developer redo k+1, since k+1 sits on k. One snapshot copy per commit costs setupCommand time (not measured). With 3 lanes × (1 developer + 3 critics) + 1 landing = 13 agents, above the ~10 the harness runs at once, so cap at 2 lanes when panels overlap.
- for the owner: The three judges check each criterion while the developer already moves on to the next one, so judging no longer slows the run, and the fast profile can keep its judges and stay all Opus.

### 3. Resume from git: fixed branch names and an inventory agent first
- confidence: high · decision: none (makes R5 concrete; D7/D12 resume behaviour kept)
- problem: The resume cache keeps only the unchanged prefix of agent() calls, and the run's call order depends on which agent finishes first. Session A: 8 of 53 results came back from cache, 17 merged groups were redeveloped and re-merged (≈65 min). The fusion's 'already merged?' grep missed them because branch names are random.
- evidence: run.js:515 copyCommand: `mktemp -d …XXXXXX` + `git worktree add -b "spec-first-$(basename "$d")"` (a random branch every time); run.js:1121 (grep on the branch name); run.js:1162-1170 (start order depends on completion order); session A resume log
- change: run.js: deterministic names `spec-first-<SPEC_ID>-integration` and `spec-first-<SPEC_ID>-lane<N>`; the worktree is reused if it exists (as integCopyCommand does at run.js:516). Developer commits carry the trailer `Spec-First-Criterion: <id>`; landing commits carry `Spec-First-Validated: <ids> (<critics>)`. The run's first agent() is always an Opus-high inventory. It reads both logs and returns validated ids and committed-but-unjudged ids. The script skips the first, sends the second to critics only, and develops the rest. SKILL L162: an interrupted run is relaunched with the same args, without counting on the cache.
- gain: Session A: ≈65 min of rework at resume → about 2–3 min of inventory (estimate). Session B's two killed runs (61 and 29 min): work committed on a lane is no longer lost.
- risk: A trailer forged or left by a failed round would skip a criterion. Only `Spec-First-Validated` on the integration branch counts as validated, and it is written only by the landing agent after verdicts.
- for the owner: A run stopped by a session close or a change of plan restarts where git says it was, instead of redoing an hour of finished work.

### Challenges
- **Owner's impression that a single agent would have been faster** — Not in the measured sessions. One developer working serially needs at least the sum of developer time: 296 min for session B run 3 (actual run 236) and ≥266 min for session A's first leg (actual 194). The impression comes from parallelism buying only 1.25–1.4× while costing 59 to 200 min of one-at-a-time fusions. A single agent would win only if the fusion overhead stayed as it is. Lanes keep the 1.67× ceiling without that overhead.
- **R1 (lots merged once at the end of the lot)** — Cross-lot dependencies are common. In run 3, G6 needs G3 (another chain), G10 needs G1 and G9, G12 needs G1, G2 and G8. A lot merged only at its end makes the others wait or develop blind. Also, one rejected criterion would hold back the whole lot's merge. Landing must happen per validated criterion (validated prefix), not per lot.
- **R2 (quick suite once per lot before its fusion)** — With landing per criterion there is no lot fusion to put it in. The quick suite belongs once on the final integration branch (light check, read by the other critics through the existing log mechanism, run.js:591-596). The tester critic behind a commit may run it in its snapshot, off the critical path.
- **maxGroups 5–6 (session A 6, session B 5) and SKILL L222 'accélère → maxGroups raised'** — Width beyond total developer time ÷ longest chain is useless: run 3 ceiling 296/177 = 1.67, and 5 slots were never all busy. Raising maxGroups cannot speed a chain-shaped spec. 'Accélère' should shorten the chain (tests, critics off the path), not widen it.

### Unknowns
- The harness's real limit on agents running at once (about 10 assumed): settle it by counting simultaneous agents in a session B journal while the light check overlaps a fusion.
- How long setupCommand takes for a detached snapshot per commit (venv/npm install): read the PREPARE commands' durations in the session B developer transcripts.
- Whether one fresh developer call per criterion costs more re-reading of the code than it saves in compactions: compare the first 10 tool calls of consecutive groups in run 3 (grep/read counts).
- CPU contention: whether 3 parallel browser-driven suites on 12 cores take longer than one each; compare the make test duration of a developer running alone against one running alongside others in run 3.
- Whether the positional resume cache can serve lane calls at all, since lanes interleave by completion order; this is why the git inventory, not the cache, should carry resume.
