// The CI no longer stops the review between two repairs (QualiSpectra sprint7-demo, 2/12/2026: the review
// stopped 14 minutes after its first repair to wait for a pipeline, while its second repair had a defect of
// its own to fix; 75 of its 176 minutes were pipeline waits). Checks what review.js now does:
// - the read after a repair is asked at once, beside the judges: the pipeline of the repair commit runs meanwhile;
// - a CI finding whose pipeline still runs is set aside, the next repair takes the other defects, no stop;
// - with no CI finding either, the repair commit is pushed beside the judges (the pipeline runs meanwhile);
// - a CI red on the commit to publish gets one more repair round when one is left, instead of ending the review;
// - its verdict is read once nothing else is left to repair: green → fixed, and no second read before
//   publishing; still running → the one wait of the review; red → its proof joins a repair round.
// Run: node --test tests/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const SRC = readFileSync(new URL('../workflows/review.js', import.meta.url), 'utf8').replace(/^export const meta/m, 'const meta')
const ROOT = '/tmp/sf-test'
const W = ROOT + '/.spec-first/copies/demo--integration'
const crit = n => Array.from({ length: n }, (_, i) => ({ id: String(i + 1), text: 'criterion ' + (i + 1) }))
const PUB = { actions: 'push the branch, open a merge request, merge it once the CI is green', criteria: ['4'] }
const base = (extra = {}) => ({ specPath: ROOT + '/docs/specs/demo.md', projectRoot: ROOT, baseCommit: 'abcdef1', criteria: crit(4), workspace: W, branch: 'spec-first/demo--integration', publish: PUB, ...extra })
const CI = (status, defects = []) => ({ status, pipeline: 'p1', check: status === 'running' ? 'glab ci status' : '', defects, cause: '', job: '', runner: '', unblock: '' })
const RED = CI('code', [{ id: '2', proof: 'test:integration fails on test_two_apps' }])

function standard(prompt, o) {
  const l = o.label
  if (l.startsWith('Origine des échecs')) return { results: o.schema.properties.results.items.properties.n.enum.map(n => ({ n, origin: 'spec', flaky: false, proof: 'fails in the copy, passes at the base' })) }
  if (l.startsWith('Préparation')) return { suiteReady: true, recorded: Object.fromEntries(o.schema.properties.recorded.required.map(n => [n, true])), launch: 'data', launchNote: '', reason: '' }
  if (/rejeux des tranches/.test(l)) return { slices: Object.fromEntries(Object.keys(o.schema.properties.slices.properties).map(n => [n, { clear: true, failing: [], why: '' }])) }
  if (l.startsWith('Testeur ')) return { verdicts: Object.fromEntries(Object.keys(o.schema.properties.verdicts.properties).map(id => [id, { verdict: 'pass', proof: 'seen' }])), findings: [], outsideSpec: [] }
  if (l.startsWith('Relecteur ')) return { findings: [], outsideSpec: [] }
  if (l.startsWith('Fusion des doublons')) return { items: prompt.split('<findings>')[1].split('</findings>')[0].trim().split('\n').map(x => JSON.parse(x)).map(f => ({ ...f, from: [f.from] })) }
  if (l.startsWith('Réparation essai')) return { changed: true, files: ['src/store.py'], summary: 'fixed', perDefect: [], decisions: [], blocker: '' }
  if (/^Après réparation/.test(l)) {
    const ns = [...(prompt.split('<your_findings>')[1] || '').split('</your_findings>')[0].matchAll(/\[(\d+)\] \(critère/g)].map(m => Number(m[1]))
    return { results: ns.map(n => ({ n, fixed: true, unverifiable: false, proof: 'fixed' })), newDefects: [] }
  }
  if (l.startsWith('CI : envoi')) return { started: true, ref: 'spec-first/demo', mr: 'https://git.example/mr/1', note: '' }
  if (l.startsWith('CI : lecture')) return CI('passed')
  if (l.startsWith('Publication essai')) return { status: 'done', steps: [{ action: 'merge', outcome: 'ok' }], reason: '', cause: '', job: '', runner: '', unblock: '' }
  return null
}

async function runReview(args, answer) {
  const calls = [], logs = []
  const g = globalThis
  g.args = args
  g.log = m => logs.push(String(m))
  g.phase = () => {}
  g.agent = async (prompt, o) => {
    calls.push({ label: o.label, prompt })
    const a = answer(prompt, o, calls)
    return a === undefined ? standard(prompt, o) : a
  }
  g.parallel = async jobs => JSON.parse(JSON.stringify(await Promise.all(jobs.map(j => j()))))
  const r = await new Function('return (async () => {\n' + SRC + '\n})()')()
  const labels = calls.map(c => c.label)
  const at = re => labels.findIndex(l => re.test(l))
  return { r, calls, logs, labels, at }
}

// The CI is red after the panel; a reviewer's defect needs two repairs.
const bug = { criterion: '3', kind: 'defect', severity: 'major', title: 'the list is not sorted', proof: 'open the list' }
const twoRounds = ci => (prompt, o) => {
  const l = o.label
  if (l.startsWith('Relecteur fiabilité')) return { findings: [bug], outsideSpec: [] }
  if (l.startsWith('Après réparation 1 — fiabilité')) return { results: [{ n: 1, fixed: false, unverifiable: false, proof: 'still unsorted' }], newDefects: [] }
  if (l.startsWith('CI : lecture')) return ci(l)
  return undefined
}

test('a pipeline still running after a repair does not stop the review: the next repair takes the other defects', async () => {
  const { r, labels, calls, at } = await runReview(base(), twoRounds(l => /après la revue/.test(l) ? RED : /réparation 1/.test(l) && !/différé/.test(l) ? CI('running') : CI('passed')))
  assert.ok(!r.error, r.error)
  assert.equal(r.waiting, null, 'the review stopped to wait: ' + JSON.stringify(r.waiting))
  assert.equal(r.repairRounds, 2)
  // The read that pushes the repair commit is asked before the judges answer.
  assert.ok(at(/^CI : lecture, réparation 1/) > at(/^Réparation essai 1/) && at(/^CI : lecture, réparation 1/) < at(/^Après réparation 1 —/), labels.join(' | '))
  // The second repair is given the reviewer's defect, not the CI's: its pipeline is not judged yet.
  const second = calls.find(c => c.label.startsWith('Réparation essai 2')).prompt.split('<defects>')[1].split('</defects>')[0]
  assert.match(second, /the list is not sorted/)
  assert.doesNotMatch(second, /CI en échec/)
  // Its verdict is read once, after the last repair; green → fixed, published without another read.
  assert.ok(at(/^CI : lecture, verdict différé, réparation 2/) > at(/^Réparation essai 2/), labels.join(' | '))
  assert.equal(labels.filter(l => /^CI : lecture, avant publication/.test(l)).length, 0, labels.join(' | '))
  assert.equal(r.pass, true)
  assert.equal(r.publication.done, true)
  assert.equal(r.repaired.length, 2)
})

test('nothing else to repair and the pipeline still runs: one wait, at the deferred read', async () => {
  const { r, labels } = await runReview(base(), (p, o) => o.label.startsWith('CI : lecture') ? (/après la revue/.test(o.label) ? RED : CI('running')) : undefined)
  assert.equal(r.repairRounds, 1, labels.join(' | '))
  assert.equal(r.pass, false)
  assert.equal(r.waiting.kind, 'ci')
  assert.deepEqual(r.waiting.waitAt, { 'verdict différé, réparation 1': 1 })
  assert.equal(r.publication.done, false)
  assert.equal(r.criteria.find(c => c.id === '2').status, 'blocked')
  assert.equal(r.criteria.find(c => c.id === '2').kind, 'externe')
})

test('resumed after that wait, the pipeline green: fixed and published, no repair again', async () => {
  const { r, labels } = await runReview(base({ waitRound: 1, waitAt: { 'verdict différé, réparation 1': 1 } }), (p, o) => o.label.startsWith('CI : lecture') ? (/après la revue/.test(o.label) ? RED : /différé/.test(o.label) ? CI('passed') : CI('running')) : undefined)
  assert.equal(r.repairRounds, 1, labels.join(' | '))
  assert.ok(labels.some(l => /^CI : lecture, verdict différé, réparation 1 — reprise 1/.test(l)), labels.join(' | '))
  assert.equal(r.pass, true)
  assert.equal(r.publication.done, true)
})

test('the deferred verdict is red: its proof goes to one more repair round', async () => {
  let reads = 0
  const { r, labels, calls } = await runReview(base(), (p, o) => {
    if (!o.label.startsWith('CI : lecture')) return undefined
    if (/après la revue/.test(o.label)) return RED
    if (/différé, réparation 1/.test(o.label)) return CI('code', [{ id: '2', proof: 'test_two_apps still fails: port taken' }])
    if (/^CI : lecture, réparation 1/.test(o.label)) return CI('running')
    reads++
    return CI('passed')
  })
  assert.equal(r.repairRounds, 2, labels.join(' | '))
  const second = calls.find(c => c.label.startsWith('Réparation essai 2')).prompt
  assert.match(second, /\[CI après réparation 1\] .*port taken/)
  assert.ok(reads >= 1)
  assert.equal(r.pass, true)
  assert.equal(r.publication.done, true)
})

test('no CI finding: a single read before publishing, as before', async () => {
  const { r, labels } = await runReview(base(), () => undefined)
  assert.deepEqual(labels.filter(l => l.startsWith('CI : lecture')), ['CI : lecture, après la revue (opus high)', 'CI : lecture, avant publication (opus high)'])
  assert.equal(r.publication.done, true)
})

// ---------------------------------------------------------------- the repair commit is pushed at once
const reviewerBug = (p, o) => o.label.startsWith('Relecteur fiabilité') ? { findings: [bug], outsideSpec: [] } : undefined

test('no CI finding: the repair commit is still pushed beside the judges; green there → published without another read', async () => {
  const { r, labels, at } = await runReview(base(), reviewerBug)
  assert.ok(at(/^CI : lecture, réparation 1/) > at(/^Réparation essai 1/) && at(/^CI : lecture, réparation 1/) < at(/^Après réparation 1 —/), labels.join(' | '))
  assert.equal(labels.filter(l => /^CI : lecture, avant publication/.test(l)).length, 0, labels.join(' | '))
  assert.equal(r.publication.done, true)
})

test('no CI finding and the pipeline of the repair still runs: the read before publishing decides', async () => {
  const { r, labels } = await runReview(base(), (p, o) => /^CI : lecture, réparation 1/.test(o.label) ? CI('running') : reviewerBug(p, o))
  assert.equal(labels.filter(l => /^CI : lecture, avant publication/.test(l)).length, 1, labels.join(' | '))
  assert.equal(r.waiting, null)
  assert.equal(r.publication.done, true)
})

// ---------------------------------------------------------------- red before publishing
test('the CI rejects the commit to publish: one more repair round, then published', async () => {
  const { r, labels, calls, logs } = await runReview(base(), (p, o) => /^CI : lecture, avant publication \(/.test(o.label) ? RED : undefined)
  assert.equal(r.repairRounds, 1, labels.join(' | '))
  assert.match(calls.find(c => c.label.startsWith('Réparation essai 1')).prompt, /test:integration fails on test_two_apps/)
  assert.ok(logs.some(l => /CI en échec avant la publication : 1 défaut\(s\), un essai de réparation de plus/.test(l)), logs.join(' | '))
  assert.equal(r.pass, true)
  assert.equal(r.publication.done, true)
  assert.equal(r.repaired.length, 1)
})

test('the CI stays red: the review ends once the repair rounds are used, nothing published', async () => {
  const { r, labels } = await runReview(base(), (p, o) => o.label.startsWith('CI : lecture') && !/après la revue/.test(o.label) ? RED : undefined)
  assert.equal(r.repairRounds, 3, labels.join(' | '))
  assert.equal(r.pass, false)
  assert.equal(r.publication.done, false)
  assert.ok(!labels.some(l => l.startsWith('Publication essai')), labels.join(' | '))
  assert.equal(r.criteria.find(c => c.id === '2').status, 'failed')
})
