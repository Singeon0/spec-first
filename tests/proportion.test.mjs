// Proportion (1.17.0): a serious defect a repair causes in code it changed is flagged to the next repair, which
// seeks one setting covering both; a « COMPROMIS: » note leaves it for the owner — « bloqué », kind « question »,
// never in relaunch, never repaired again. Born of the QualiSpectra session of 3/12/2026: a 30 s time limit, then
// a polling loop, then a replaced fetch, for what one generous limit settled.
// Run: node --test tests/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const SRC = readFileSync(new URL('../workflows/review.js', import.meta.url), 'utf8').replace(/^export const meta/m, 'const meta')

async function runReview(args, answer) {
  const calls = []
  const g = globalThis
  g.args = args
  g.log = () => {}
  g.phase = () => {}
  g.agent = async (prompt, o) => {
    calls.push({ label: o.label, prompt })
    if (o.label.startsWith('Préparation')) return { suiteReady: true, recorded: Object.fromEntries(o.schema.properties.recorded.required.map(n => [n, true])), launch: 'data', launchNote: '', reason: '' }
    return answer(prompt, o)
  }
  g.parallel = async jobs => JSON.parse(JSON.stringify(await Promise.all(jobs.map(j => j()))))
  const r = await new Function(`return (async () => {\n${SRC}\n})()`)()
  return { r, calls }
}

const WS = '/tmp/sf-test/.spec-first/copies/demo--integration'
const ARGS = {
  specPath: '/tmp/sf-test/docs/specs/demo.md',
  projectRoot: '/tmp/sf-test',
  baseCommit: 'abcdef1',
  criteria: [{ id: '1', text: 'a failed load shows a clear message and a new try reloads' }, { id: '2', text: 'the export keeps every column' }],
  workspace: WS,
  branch: 'spec-first/demo--integration',
  focus: [{ id: '1', reviewer: 'reliability', finding: 'a load that never ends leaves the screen stuck, no message' }],
}

// The judges: round 0 sees the finding still there; after repair 1 it is fixed, but the reliability judge proves
// a new serious defect in the file repair 1 changed; after repair 2 nothing is fixed.
const newDefect = over => ({ criterion: '1', kind: 'defect', severity: 'major', title: 'a slow but working link now fails at the limit', proof: 'throttled link: error after the limit', where: 'src/load.py, load()', cause: 'code', ...over })
const scenario = ({ nd = newDefect(), dev2 }) => (prompt, o) => {
  if (o.label.startsWith('Rejugement')) return { results: [{ n: 1, fixed: false, proof: 'still stuck' }], newDefects: [] }
  if (o.label.startsWith('Réparation essai 1')) return { changed: true, files: [`${WS}/src/load.py`], summary: 'a time limit on the load', perDefect: [{ n: 1, done: true, note: '' }], decisions: [], blocker: '' }
  if (o.label.startsWith('Réparation essai 2')) return dev2(prompt)
  if (o.label.startsWith('Réparation essai')) return { changed: true, files: [], summary: 'again', perDefect: [], decisions: [], blocker: '' }
  if (/^Après réparation 1 — fiabilit/.test(o.label)) return { results: [{ n: 1, fixed: true, proof: 'message after the limit' }], newDefects: nd ? [nd] : [] }
  if (/^Après réparation \d — rejeux/.test(o.label)) return { slices: {} }
  if (/^Après réparation 1/.test(o.label)) return { results: [{ n: 1, fixed: true, proof: 'ok' }], newDefects: [] }
  if (/^Après réparation/.test(o.label)) return { results: [{ n: 2, fixed: false, proof: 'still fails' }], newDefects: [] }
  return null
}

test('a compromise named on a defect born of the previous repair goes to the owner, never to a third repair', async () => {
  const { r, calls } = await runReview(ARGS, scenario({ dev2: () => ({ changed: false, files: [], summary: 'no single limit covers both', perDefect: [{ n: 2, done: false, note: 'COMPROMIS: une limite courte signale vite un serveur muet mais coupe les liens lents. / Une limite longue laisse finir les liens lents mais fait attendre longtemps le message.' }], decisions: [], blocker: '' }) }))
  assert.ok(!r.error, r.error)
  const p2 = calls.find(c => c.label.startsWith('Réparation essai 2'))
  assert.ok(p2, 'no second repair')
  assert.match(p2.prompt, /arose from repair 1, in code it changed/)
  assert.match(p2.prompt, /COMPROMIS/)
  assert.ok(!calls.some(c => c.label.startsWith('Réparation essai 3')), 'a third repair ran on the compromise')
  assert.equal(r.tradeoffs.length, 1)
  assert.match(r.tradeoffs[0].options, /limite courte/)
  const c1 = r.criteria.find(c => c.id === '1')
  assert.equal(c1.status, 'blocked')
  assert.equal(c1.kind, 'question')
  assert.ok(!r.relaunch.some(x => x.id === '1'), 'a compromise must never be relaunched as a failure')
  assert.equal(r.pass, false)
  assert.ok(r.journal.fates.some(f => f.fate === 'compromis'))
  assert.ok(r.focus.some(x => x.id === '1' && x.reviewer === 'reliability'), 'the focus review after his answer needs the compromise in focus')
})

test('a plain regression in code the repair changed is still repaired: the flag only adds a sentence', async () => {
  const { r, calls } = await runReview(ARGS, scenario({ dev2: () => ({ changed: true, files: [`${WS}/src/load.py`], summary: 'fixed', perDefect: [{ n: 2, done: true, note: '' }], decisions: [], blocker: '' }) }))
  assert.ok(!r.error, r.error)
  assert.match(calls.find(c => c.label.startsWith('Réparation essai 2')).prompt, /arose from repair 1/)
  assert.equal(r.tradeoffs.length, 0)
  assert.ok(calls.some(c => c.label.startsWith('Réparation essai 3')), 'the defect still open goes to the next round as before')
})

for (const [why, nd] of [['minor', newDefect({ severity: 'minor' })], ['caused by the environment', newDefect({ cause: 'environment' })], ['in a file the repair did not change', newDefect({ where: 'src/export.py, write()' })]]) {
  test(`a new defect ${why} is not flagged, and a « COMPROMIS: » note on it changes nothing`, async () => {
    const { r, calls } = await runReview(ARGS, scenario({ nd, dev2: () => ({ changed: false, files: [], summary: '', perDefect: [{ n: 2, done: false, note: 'COMPROMIS: a / b' }], decisions: [], blocker: '' }) }))
    assert.ok(!r.error, r.error)
    const p2 = calls.find(c => c.label.startsWith('Réparation essai 2'))
    if (p2) assert.doesNotMatch(p2.prompt, /arose from repair 1/)
    assert.equal(r.tradeoffs.length, 0)
  })
}

test('the severity rule ties « major » to the spec\'s realistic use, and the repair asks for the smallest repair', async () => {
  assert.match(SRC, /"major" \(real harm in the realistic use/)
  assert.match(SRC, /The smallest repair that holds: a constant, a bound, a message/)
  assert.match(SRC, /its goal, realistic use, out-of-scope list/)
})

test('the SKILL carries the realistic use, the fourth spec reviewer and the compromise for the owner', () => {
  const skill = readFileSync(new URL('../skills/spec-first/SKILL.md', import.meta.url), 'utf8')
  for (const s of ['« Usage réaliste », a section of the spec', 'a fourth sub-agent `opus-xhigh`, angle **proportion**', 'sized on the slowest or largest case of the realistic use, never on a fast measurement', 'its thresholds and the conditions it is measured in', 'never « exact » where the old one was not', 'the proportion sub-agent (spec review, above) reads your new text', '`tradeoffs` (« compromis »', 'then a `focus` review on that finding with his rule'])
    assert.ok(skill.includes(s), s)
})

test('the plugin version is 1.17.0', () => {
  assert.equal(JSON.parse(readFileSync(new URL('../.claude-plugin/plugin.json', import.meta.url), 'utf8')).version, '1.17.0')
})
