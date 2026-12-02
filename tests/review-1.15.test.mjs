// 1.15.0 (2/12/2026) — four changes drawn from the QualiSpectra sprint7-demo session and from two write-ups of the
// Claude Code team (code review at scale; ambition and verification). Checks what review.js now does:
// - amendment: criteria added or changed after a review → a panel sized by the risk of the change (three angles
//   always, the three others where the preparation finds their matter, all six when it is sensitive or large),
//   reviewers reading only what changed since, testers on the amended criteria and the ones the change reaches;
// - a red suite is sorted once at the base commit: a test failing there too is « antérieur à la spec » — reported,
//   never repaired, never a failure of the review; in doubt it stays a defect of the spec;
// - after a repair the judges judge the repair: a finding already on record is dropped, a major defect proven
//   is always repaired (a fixed one that comes back is a regression, never a repeat); what a judge notices that
//   the repair did not cause goes in one line, « tardif », reported and not repaired;
// - a journal: what each finding became, per source, and the rounds it took to pass.
// Run: node --test tests/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const SRC = readFileSync(new URL('../workflows/review.js', import.meta.url), 'utf8').replace(/^export const meta/m, 'const meta')
const ROOT = '/tmp/sf-test'
const W = ROOT + '/.spec-first/copies/demo--integration'
const REPLAY = ROOT + '/.spec-first/harness/demo/replay'
const SINCE = 'feedbee1234'
const crit = n => Array.from({ length: n }, (_, i) => ({ id: String(i + 1), text: 'criterion ' + (i + 1) }))
const base = (extra = {}) => ({ specPath: ROOT + '/docs/specs/demo.md', projectRoot: ROOT, baseCommit: 'abcdef1', criteria: crit(12), workspace: W, branch: 'spec-first/demo--integration', testCommand: 'make test', ...extra })
const RISK = (over = {}) => ({ files: 4, lines: 120, sensitive: '', security: '', performance: '', usage: '', reached: [], ...over })

function standard(prompt, o, risk) {
  const l = o.label
  if (l.startsWith('Origine des échecs')) return { results: o.schema.properties.results.items.properties.n.enum.map(n => ({ n, origin: 'spec', flaky: false, proof: 'fails in the copy, passes at the base' })) }
  if (l.startsWith('Préparation')) return { suiteReady: true, recorded: Object.fromEntries(o.schema.properties.recorded.required.map(n => [n, true])), launch: 'data', launchNote: '', reason: '', ...(o.schema.properties.amendment ? { amendment: risk } : {}) }
  if (/^(Suite complète|Après réparation \d — suite complète)/.test(l)) return { verdict: 'pass', key: 'full-abc', failures: [], note: '', unblock: '' }
  if (/rejeux des tranches/.test(l)) return { slices: Object.fromEntries(Object.keys(o.schema.properties.slices.properties).map(n => [n, { clear: true, failing: [], why: '' }])) }
  if (l.startsWith('Testeur ')) return { verdicts: Object.fromEntries(Object.keys(o.schema.properties.verdicts.properties).map(id => [id, { verdict: 'pass', proof: 'journey ran', replay: REPLAY + '/c' + id + '.sh' }])), findings: [], outsideSpec: [] }
  if (l.startsWith('Relecteur ')) return { findings: [], outsideSpec: [] }
  if (l.startsWith('Fusion des doublons')) return { items: prompt.split('<findings>')[1].split('</findings>')[0].trim().split('\n').map(x => JSON.parse(x)).map(f => ({ ...f, from: [f.from] })) }
  if (l.startsWith('Pistes')) return { results: [] }
  if (l.startsWith('Réparation essai')) return { changed: true, files: ['src/store.py'], summary: 'fixed', perDefect: [], decisions: [], blocker: '' }
  if (/^(Après réparation|Rejugement)/.test(l)) {
    const ns = [...(prompt.split('<your_findings>')[1] || '').split('</your_findings>')[0].matchAll(/\[(\d+)\] \(critère/g)].map(m => Number(m[1]))
    return { results: ns.map(n => ({ n, fixed: true, unverifiable: false, proof: 'fixed' })), newDefects: [] }
  }
  return null
}

async function runReview(args, answer = () => undefined, risk = RISK()) {
  const calls = [], logs = []
  const g = globalThis
  g.args = args
  g.log = m => logs.push(String(m))
  g.phase = () => {}
  g.agent = async (prompt, o) => {
    calls.push({ label: o.label, prompt, schema: o.schema, model: o.model, effort: o.effort })
    const a = answer(prompt, o)
    return a === undefined ? standard(prompt, o, risk) : a
  }
  g.parallel = async jobs => JSON.parse(JSON.stringify(await Promise.all(jobs.map(j => j()))))
  const r = await new Function('return (async () => {\n' + SRC + '\n})()')()
  const labels = calls.map(c => c.label)
  const by = re => calls.filter(c => re.test(c.label))
  return { r, calls, logs, labels, by }
}
const reviewers = labels => labels.filter(l => l.startsWith('Relecteur ')).map(l => l.replace(/^Relecteur /, '').replace(/ \(.*/, ''))
const AMEND = { amendment: { since: SINCE, criteria: ['11', '12'] } }

// ---------------------------------------------------------------- amendment
test('an amendment with nothing sensitive: three reviewers, one tester on the amended criteria, the others keep their verdict', async () => {
  const { r, labels, by, logs } = await runReview(base(AMEND))
  assert.ok(!r.error, r.error)
  assert.deepEqual(reviewers(labels), ['propriétaire', 'fiabilité', 'intégration et maintenance'])
  assert.deepEqual(by(/^Testeur \d/).map(c => Object.keys(c.schema.properties.verdicts.properties)), [['11', '12']])
  assert.equal(r.review, 'avenant')
  assert.deepEqual(r.amendment.skipped, ['sécurité', 'performance', 'usage'])
  assert.equal(r.amendment.full, '')
  assert.equal(r.pass, true)
  assert.equal(r.counts.validated, 12)
  assert.equal(r.criteria.find(c => c.id === '3').proof, 'validé par la revue précédente')
  assert.equal(r.journeys, undefined)
  assert.ok(logs.some(l => /^Avenant : critères 11, 12 depuis feedbee123/.test(l)), logs.join(' | '))
  // Still every agent Opus xhigh in the panel, the suite beside it.
  for (const c of by(/^(Relecteur|Testeur)/)) assert.deepEqual([c.model, c.effort], ['opus', 'xhigh'], c.label)
  assert.equal(by(/^Suite complète/).length, 1)
})

test('the reviewers and testers of an amendment read what changed since the earlier review, not the whole spec', async () => {
  const { by } = await runReview(base(AMEND))
  for (const c of by(/^(Relecteur|Testeur \d)/)) {
    assert.ok(c.prompt.includes('git -C ' + W + ' diff ' + SINCE), c.label)
    assert.match(c.prompt, /This review is an AMENDMENT to a spec already reviewed: criteria 11, 12 were added or changed/, c.label)
    assert.match(c.prompt, /neither introduce nor reach → "outsideSpec", never a finding/, c.label)
  }
  assert.match(by(/^Relecteur propriétaire/)[0].prompt, /^You are one of 3 independent reviewers/)
  const prep = by(/^Préparation/)[0]
  assert.match(prep.prompt, /The amendment's risk, in "amendment" — facts read in the change, you judge no defect/)
  assert.ok(prep.prompt.includes('diff --shortstat ' + SINCE))
  assert.deepEqual(prep.schema.properties.amendment.properties.reached.items.enum.length, 12)
})

test('the change gives a reviewer something to judge → that reviewer joins; the criteria it reaches are replayed live', async () => {
  const { r, labels, by } = await runReview(base(AMEND), undefined, RISK({ security: 'a new query built from the search field', reached: ['3', '11', '99'] }))
  assert.deepEqual(reviewers(labels), ['propriétaire', 'fiabilité', 'sécurité', 'intégration et maintenance'])
  assert.deepEqual(r.amendment.reached, ['3'])
  const t = by(/^Testeur 1/)[0]
  assert.deepEqual(Object.keys(t.schema.properties.verdicts.properties).sort(), ['11', '12', '3'])
  assert.match(t.prompt, /Criteria 3 are not amended: the change reaches them — replay their main path, live/)
  assert.equal(r.criteria.find(c => c.id === '3').proof, 'journey ran')
  assert.deepEqual(r.amendment.why, { security: 'a new query built from the search field' })
})

test('a sensitive or a large change, or a change nobody could read → all six reviewers', async () => {
  for (const risk of [RISK({ sensitive: 'the session cookie' }), RISK({ files: 31 }), RISK({ lines: 1001 }), null]) {
    const { r, labels } = await runReview(base(AMEND), undefined, risk)
    assert.equal(reviewers(labels).length, 6, JSON.stringify(risk))
    assert.ok(r.amendment.full, JSON.stringify(risk))
    assert.deepEqual(r.amendment.skipped, [])
  }
})

test('twenty amended criteria: three testers, in slices; a first review is never an amendment by itself', async () => {
  const ids = Array.from({ length: 20 }, (_, i) => String(i + 1))
  const { by } = await runReview(base({ criteria: crit(30), amendment: { since: SINCE, criteria: ids } }))
  assert.equal(by(/^Testeur \d/).length, 3)
  const full = await runReview(base())
  assert.equal(reviewers(full.labels).length, 6)
  assert.equal(full.by(/^Testeur \d/).length, 2)
  assert.equal(full.r.review, 'complète')
  assert.equal(full.r.amendment, undefined)
})

test('wrong amendment args are refused with a sentence that says what to pass', async () => {
  for (const a of [{ criteria: ['11'] }, { since: 'not a hash', criteria: ['11'] }, { since: SINCE, criteria: [] }, { since: SINCE, criteria: ['77'] }, 'yes']) {
    const { r } = await runReview(base({ amendment: a }))
    assert.match(r.error || '', /args\.amendment must be \{ since/, JSON.stringify(a))
  }
  const { r } = await runReview(base({ ...AMEND, focus: [{ id: '11', reviewer: 'owner', finding: 'x' }] }))
  assert.match(r.error, /amendment and args\.focus do not go together/)
})

test('a defect found on an amendment is repaired and re-judged like any other', async () => {
  const bug = { criterion: '11', kind: 'defect', severity: 'major', title: 'the new filter forgets its value', proof: 'reload the page' }
  const { r, by } = await runReview(base(AMEND), (p, o) => o.label.startsWith('Relecteur fiabilité') ? { findings: [bug], outsideSpec: [] } : undefined)
  assert.equal(by(/^Réparation essai 1/).length, 1)
  assert.match(by(/^Réparation essai 1/)[0].prompt, /A panel \(3 reviewers, live testers\)/)
  assert.equal(by(/^Après réparation 1 — fiabilité/).length, 1)
  assert.equal(r.repaired.length, 1)
  assert.equal(r.pass, true)
})

// ---------------------------------------------------------------- failing tests sorted at the base commit
const RED = fs => ({ verdict: 'fail', key: 'full-1', failures: fs, note: '', unblock: '' })
const F_EXPORT = { criterion: '2', test: 'test_export', proof: 'AssertionError: 3 != 4' }
const F_SOCKET = { criterion: 'general', test: 'test_two_apps', proof: 'OSError: port 8050 already in use' }
const origin = map => (p, o) => o.label.startsWith('Origine des échecs') ? { results: [...p.split('<failing_tests>')[1].split('</failing_tests>')[0].matchAll(/\[(\d+)\] (\S+) —/g)].map(m => ({ n: Number(m[1]), ...map[m[2]] })) } : undefined

test('a test that fails at the base commit too is « antérieur à la spec »: reported, not repaired, and the review passes', async () => {
  const { r, by, logs } = await runReview(base(), (p, o) => {
    if (/^Suite complète/.test(o.label)) return RED([F_SOCKET])
    return origin({ test_two_apps: { origin: 'preexisting', flaky: true, proof: 'at abcdef1: pytest tests/test_apps.py::test_two_apps → 2 failed of 5 runs' } })(p, o)
  })
  const ask = by(/^Origine des échecs — suite complète, revue/)
  assert.equal(ask.length, 1)
  assert.deepEqual([ask[0].model, ask[0].effort], ['opus', 'high'])
  assert.match(ask[0].prompt, /worktree add --detach "\$d\/wt" abcdef1/)
  assert.match(ask[0].prompt, /"preexisting" only when it fails at the base the way it fails in the copy/)
  assert.match(ask[0].prompt, /in doubt → "spec"/)
  assert.equal(by(/^Réparation essai/).length, 0)
  assert.equal(r.pass, true)
  assert.deepEqual(r.preexisting.map(x => [x.test, x.flaky]), [['test_two_apps', true]])
  assert.deepEqual(r.suite.runs.map(x => [x.verdict, x.onlyPreexisting]), [['fail', true]])
  assert.match(r.state.text, /Tests en échec avant la spec \(hors réparation\) : test_two_apps/)
  assert.ok(logs.some(l => /1 test\(s\) en échec avant la spec \(instables\), hors réparation — rien d'autre en échec/.test(l)), logs.join(' | '))
})

test('one test of the spec, one from before: only the spec\'s goes to the repair; the old one is not sorted twice', async () => {
  let suites = 0
  const { r, by } = await runReview(base(), (p, o) => {
    if (/^Suite complète/.test(o.label)) return RED([F_EXPORT, F_SOCKET])
    if (/^Après réparation \d — suite complète/.test(o.label)) return ++suites && RED([F_SOCKET])
    return origin({ test_export: { origin: 'spec', flaky: false, proof: 'passes at the base' }, test_two_apps: { origin: 'preexisting', flaky: false, proof: 'fails at abcdef1 too' } })(p, o)
  })
  const repair = by(/^Réparation essai 1/)[0].prompt.split('<defects>')[1].split('</defects>')[0]
  assert.match(repair, /test en échec : test_export/)
  assert.doesNotMatch(repair, /test_two_apps/)
  assert.equal(by(/^Origine des échecs/).length, 1, 'sorted once, at the panel')
  assert.equal(suites, 1)
  assert.equal(r.repairRounds, 1)
  assert.equal(r.repaired.length, 1)
  assert.equal(r.pass, true, 'red only on the old test after the repair: green for the spec')
  assert.equal(r.preexisting.length, 1)
})

test('in doubt it stays a defect of the spec: no answer, « spec », or « preexisting » without a proof', async () => {
  for (const ans of [null, { origin: 'spec', flaky: true, proof: 'fails one run in three here, never at the base' }, { origin: 'preexisting', flaky: false, proof: ' ' }]) {
    const { r, by } = await runReview(base(), (p, o) => {
      if (/^Suite complète/.test(o.label)) return RED([F_SOCKET])
      if (o.label.startsWith('Origine des échecs')) return ans ? { results: [{ n: 1, ...ans }] } : null
      return undefined
    })
    assert.equal(by(/^Réparation essai 1/).length, 1, JSON.stringify(ans))
    assert.deepEqual(r.preexisting, [])
  }
})

test('the CI readers are told which tests fail before the spec: a job red on them alone is not a defect of the spec', async () => {
  const PUB = { publish: { actions: 'push the branch, open a merge request, merge it once the CI is green', criteria: ['12'] } }
  const { by, r } = await runReview(base(PUB), (p, o) => {
    const l = o.label
    if (/^Suite complète/.test(l)) return RED([F_SOCKET])
    if (l.startsWith('CI : envoi')) return { started: true, ref: 'spec-first/demo', mr: 'https://git.example/mr/1', note: '' }
    if (l.startsWith('CI : lecture')) return { status: 'passed', pipeline: 'p1', check: '', defects: [], cause: '', job: '', runner: '', unblock: '' }
    if (l.startsWith('Publication essai')) return { status: 'done', steps: [{ action: 'merge', outcome: 'ok' }], reason: '', cause: '', job: '', runner: '', unblock: '' }
    return origin({ test_two_apps: { origin: 'preexisting', flaky: true, proof: 'fails at abcdef1 too' } })(p, o)
  })
  const reads = by(/^CI : lecture/)
  assert.ok(reads.length >= 1)
  for (const c of reads) assert.match(c.prompt, /Tests known to fail before this spec, proven at its base commit — not defects of the spec: test_two_apps\./, c.label)
  assert.equal(r.publication.done, true)
})

// ---------------------------------------------------------------- convergence after a repair
const bug = { criterion: '3', kind: 'defect', severity: 'major', title: 'The list is not sorted', proof: 'open the list' }
const afterRepair = newDefects => (p, o) => {
  if (o.label.startsWith('Relecteur fiabilité')) return { findings: [bug, { criterion: '5', kind: 'defect', severity: 'minor', title: 'a typo in the empty state', proof: 'src/empty.html:3' }], outsideSpec: [] }
  if (o.label.startsWith('Après réparation 1 — fiabilité')) return { results: [{ n: 1, fixed: true, unverifiable: false, proof: 'sorted now' }], newDefects, late: ['critère 7 — src/legacy.py: an odd default'] }
  return undefined
}

test('after a repair the judges are told to judge the repair, and what is already on record', async () => {
  const { by } = await runReview(base(), afterRepair([]))
  const j = by(/^Après réparation 1 — fiabilité/)[0]
  assert.match(j.prompt, /newDefects: only what repair 1 itself broke, proven/)
  assert.match(j.prompt, /You judge the repair, not the spec again: no new exploration of what it did not touch/)
  assert.match(j.prompt, /Already reported, by you or by others — never again, in the same words or in others, unless repair 1 made it worse[^\n]*:\n- \(critère 5\) a typo in the empty state\n/)
  assert.match(j.prompt, /a finding that was fixed and is back counts/)
  assert.ok(j.schema.properties.late, 'a place for what the repair did not cause')
})

test('a finding still on record is dropped when reported again; what the repair did not cause goes in one line, « tardif »', async () => {
  const { r, by, logs } = await runReview(base(), afterRepair([
    { criterion: '5', kind: 'defect', severity: 'minor', title: 'A typo in the empty state!', proof: 'src/empty.html:3' },
  ]))
  assert.equal(by(/^Réparation essai/).length, 1)
  assert.deepEqual(r.late, [{ by: 'fiabilité', round: 1, note: 'critère 7 — src/legacy.py: an odd default' }])
  assert.equal(r.minor.length, 1, 'the typo once, not twice')
  assert.equal(r.journal.findings.repeated, 1)
  assert.equal(r.journal.findings.late, 1)
  assert.equal(r.pass, true)
  assert.ok(logs.some(l => /1 note\(s\) tardive\(s\), hors réparation/.test(l)), logs.join(' | '))
})

test('a defect a judge proves after a repair is always repaired — wherever it sits, whatever its place', async () => {
  for (const d of [
    { criterion: '4', kind: 'defect', severity: 'major', title: 'saving twice duplicates the row', proof: 'click save twice', where: 'src/store.py: save' },
    { criterion: '5', kind: 'defect', severity: 'major', title: 'the detail screen shows an empty table', proof: 'open a detail', where: 'src/ui/list.js: render' },
    { criterion: '7', kind: 'defect', severity: 'blocking', title: 'criterion 7 does not hold', proof: 'import fails' },
  ]) {
    const { r, by } = await runReview(base(), afterRepair([d]))
    assert.equal(by(/^Réparation essai/).length, 2, d.title)
    assert.match(by(/^Réparation essai 2/)[0].prompt, new RegExp(d.title))
    assert.equal(r.repaired.length, 2)
    assert.equal(r.pass, true)
  }
})

test('a finding that was fixed and comes back is a regression, never a repeat; so is a minor one back as a major', async () => {
  // Round 1 fixes the sort; repair 2 (for another defect) breaks it again, reported in the same words.
  const other = { criterion: '4', kind: 'defect', severity: 'major', title: 'saving twice duplicates the row', proof: 'click save twice' }
  const { r, by } = await runReview(base(), (p, o) => {
    const l = o.label
    if (l.startsWith('Relecteur fiabilité')) return { findings: [bug, other], outsideSpec: [] }
    if (l.startsWith('Après réparation 1 — fiabilité')) return { results: [{ n: 1, fixed: true, unverifiable: false, proof: 'sorted' }, { n: 2, fixed: false, unverifiable: false, proof: 'still twice' }], newDefects: [] }
    if (l.startsWith('Après réparation 2 — fiabilité')) return { results: [{ n: 2, fixed: true, unverifiable: false, proof: 'once' }], newDefects: [{ ...bug, severity: 'blocking' }] }
    return undefined
  })
  const j2 = by(/^Après réparation 2 — fiabilité/)[0].prompt
  assert.doesNotMatch(j2.split('Already reported')[1] || '', /The list is not sorted/, 'a fixed finding is not on the never-again list')
  assert.equal(r.journal.findings.repeated, 0)
  assert.equal(by(/^Réparation essai/).length, 3, 'the regression gets its repair round')
  assert.match(by(/^Réparation essai 3/)[0].prompt, /The list is not sorted/)
  // A minor on record, back as a major after the repair: kept.
  const back = await runReview(base(), afterRepair([{ criterion: '5', kind: 'defect', severity: 'major', title: 'a typo in the empty state', proof: 'the empty state now shows raw HTML' }]))
  assert.equal(back.by(/^Réparation essai/).length, 2)
  assert.equal(back.r.journal.findings.repeated, 0)
})

test('a suite failure sent to repair, then proven older than the spec, is set aside — never counted as repaired', async () => {
  let asked = 0
  const { r } = await runReview(base(), (p, o) => {
    const l = o.label
    if (/^Suite complète/.test(l) || /^Après réparation \d — suite complète/.test(l)) return RED([F_SOCKET])
    if (l.startsWith('Origine des échecs')) return ++asked <= 2 ? null : { results: [{ n: 1, origin: 'preexisting', flaky: true, proof: 'fails at abcdef1 too, 2 runs in 5' }] }
    return undefined
  })
  assert.deepEqual(r.repaired, [])
  assert.deepEqual(r.preexisting.map(x => x.test), ['test_two_apps'])
  assert.equal(r.journal.fates[0].fate, 'antérieur à la spec')
  assert.equal(r.repairRounds, 1)
  assert.equal(r.open.length, 0)
})

test('the sorter is told that a test failing more often than at the base is the spec\'s', async () => {
  const { by } = await runReview(base(), (p, o) => /^Suite complète/.test(o.label) ? RED([F_SOCKET]) : undefined)
  const p = by(/^Origine des échecs/)[0].prompt
  assert.match(p, /fails on all five runs in the copy but on two at most at the base → the spec made it worse: "spec"/)
  assert.match(p, /fails now and then on both → "preexisting", "flaky": true/)
  assert.match(p, /keep the path it prints: a shell variable does not survive to your next command/)
})

// ---------------------------------------------------------------- an amendment, the edges
test('an amendment listing every criterion is refused: that is a first review', async () => {
  const { r } = await runReview(base({ criteria: crit(3), amendment: { since: SINCE, criteria: ['1', '2', '3'] } }))
  assert.match(r.error, /lists every criterion of the spec: that is a first review/)
})

test('an amendment whose since is the base commit is refused: nothing was reviewed before it', async () => {
  const b = base()
  const { r } = await runReview(base({ amendment: { since: b.baseCommit, criteria: ['1'] } }))
  assert.match(r.error, /since is the base commit of the spec/)
})

test('the testers are counted once the reached criteria are known: one amended and twenty reached → three testers', async () => {
  const reached = Array.from({ length: 20 }, (_, i) => String(i + 1))
  const { by, r } = await runReview(base({ criteria: crit(30), amendment: { since: SINCE, criteria: ['30'] } }), undefined, RISK({ reached }))
  const slices = by(/^Testeur \d/).map(c => Object.keys(c.schema.properties.verdicts.properties))
  assert.equal(slices.length, 3)
  assert.equal(slices.flat().length, 21)
  assert.ok(slices.every(s => s.length <= 8), JSON.stringify(slices))
  assert.equal(r.counts.validated, 30)
})

test('after a repair of an amendment, the criteria it did not test are checked: the ones the repair reaches are replayed live', async () => {
  const defect = { criterion: '11', kind: 'defect', severity: 'major', title: 'the new filter forgets its value', proof: 'reload the page' }
  const play = kept => runReview(base(AMEND), (p, o) => {
    const l = o.label
    if (l.startsWith('Relecteur fiabilité')) return { findings: [defect], outsideSpec: [] }
    if (/critères hors avenant/.test(l)) return kept
    if (l.startsWith('Après réparation 1 — testeur')) return { results: [...p.matchAll(/^\[(\d+)\] \(critère/gm)].map(m => ({ n: Number(m[1]), fixed: true, unverifiable: false, proof: 'ok' })), newDefects: /criterion id="3"/.test(p) ? [{ criterion: '3', kind: 'defect', severity: 'blocking', title: 'criterion 3 broken by the repair', proof: 'the old list is empty' }] : [] }
    return undefined
  })
  const a = await play({ reached: ['3'], why: 'src/store.py is on the path of criterion 3' })
  const helper = a.by(/^Après réparation 1 — critères hors avenant/)
  assert.equal(helper.length, 1)
  assert.deepEqual(helper[0].schema.properties.reached.items.enum.length, 10)
  const tester = a.by(/^Après réparation 1 — testeur/)[0]
  assert.match(tester.prompt, /<criterion id="3"/)
  assert.equal(a.by(/^Réparation essai 2/).length, 1, 'the regression on a kept criterion is repaired')
  assert.match(a.by(/^Réparation essai 2/)[0].prompt, /criterion 3 broken by the repair/)
  assert.deepEqual(a.r.amendment.reached, ['3'])
  // Nothing reached: no kept criterion joins a slice; the helper silent: the review cannot pass.
  const b = await play({ reached: [], why: '' })
  assert.equal(b.r.pass, true)
  assert.deepEqual(b.r.amendment.reached, [])
  const c = await play(null)
  assert.equal(c.r.pass, false)
  assert.ok(c.r.silent.some(s => /critères hors avenant/.test(s)), JSON.stringify(c.r.silent))
})

// ---------------------------------------------------------------- the journal
test('the journal says what each finding became, per source, and the rounds it took to pass', async () => {
  const lead = { criterion: '8', kind: 'lead', severity: 'major', title: 'the page may flicker', proof: 'open it on a slow network' }
  const { r, logs } = await runReview(base(), (p, o) => {
    if (o.label.startsWith('Relecteur usage')) return { findings: [lead], outsideSpec: [] }
    if (o.label.startsWith('Pistes')) return { results: [...p.matchAll(/^\[(\d+)\] /gm)].map(m => ({ n: Number(m[1]), outcome: 'dismissed', proof: 'no flicker in ten loads' })) }
    return afterRepair([])(p, o)
  })
  const j = r.journal
  assert.deepEqual(j.panel, { reviewers: ['propriétaire', 'fiabilité', 'sécurité', 'performance', 'intégration et maintenance', 'usage'], testers: 2, kind: 'complète' })
  assert.equal(j.repairRounds, 1)
  assert.equal(j.roundsToGreen, 1)
  assert.equal(j.findings.raised, 3)
  assert.equal(j.findings['réparé'], 1)
  assert.equal(j.findings.mineur, 1)
  assert.equal(j.findings['piste écartée'], 1)
  assert.deepEqual(j.bySource['fiabilité'], { raised: 2, 'réparé': 1, mineur: 1 })
  assert.deepEqual(j.bySource.usage, { raised: 1, 'piste écartée': 1 })
  assert.deepEqual(j.fates.find(x => x.fate === 'réparé'), { n: 1, criterion: '3', severity: 'major', by: ['fiabilité'], fate: 'réparé', round: 1 })
  assert.deepEqual(j.suite, { runs: 2 })
  assert.ok(logs.some(l => /^Journal : 3 constat\(s\) — .*1 réparé.* ; passe en 1 essai\(s\) de réparation/.test(l)), logs.join(' | '))
})

test('a review that does not pass has no rounds to green', async () => {
  const { r } = await runReview(base(), (p, o) => {
    if (o.label.startsWith('Relecteur fiabilité')) return { findings: [bug], outsideSpec: [] }
    if (/^Après réparation \d — fiabilité/.test(o.label)) return { results: [{ n: 1, fixed: false, unverifiable: false, proof: 'still unsorted' }], newDefects: [] }
    return undefined
  })
  assert.equal(r.pass, false)
  assert.equal(r.journal.repairRounds, 3)
  assert.equal(r.journal.roundsToGreen, null)
  assert.equal(r.journal.findings.ouvert, 1)
})
