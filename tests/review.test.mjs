import fs from 'node:fs'
import assert from 'node:assert/strict'

const src = fs.readFileSync(new URL('../workflows/review.js', import.meta.url), 'utf8').replace('export const meta', 'const meta')
const AF = Object.getPrototypeOf(async function () {}).constructor
const run = (args, agent) => new AF('args', 'agent', 'log', src)(args, agent, () => {})
const base = { specPath: '/p/specs/x.md', projectRoot: '/p', baseCommit: 'abc1234', criteria: [{ id: '1', text: 'a' }, { id: '2', text: 'b' }] }
const ok = ids => ({ verdicts: ids.map(id => ({ id, verdict: 'pass', proof: 'ok' })), findings: [], environmentProblems: [] })
let n = 0
const t = async (name, fn) => { await fn(); n++; console.log('ok', name) }

await t('empty criteria refused', async () => {
  const r = await run({ ...base, criteria: [], panel: [{ name: 'a', brief: 'x' }] }, async () => null)
  assert.match(r.error, /criteria is empty/)
})
await t('empty panel refused', async () => {
  assert.match((await run({ ...base }, async () => null)).error, /panel is empty/)
})
await t('unknown criterion refused', async () => {
  assert.match((await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['9'] }] }, async () => null)).error, /not in args.criteria: 9/)
})
await t('panel cap', async () => {
  const panel = Array.from({ length: 6 }, (_, i) => ({ name: `m${i}`, brief: 'x', criteria: ['1', '2'] }))
  assert.match((await run({ ...base, panel }, async () => null)).error, /limit is 5/)
  assert.match((await run({ ...base, partialRerun: true, panel: panel.slice(0, 3) }, async () => null)).error, /limit is 2 for a re-run/)
  assert.equal((await run({ ...base, panel: panel.slice(0, 5) }, async () => ok(['1', '2']))).pass, true)
  assert.equal((await run({ ...base, partialRerun: true, panel: panel.slice(0, 2) }, async () => ok(['1', '2']))).pass, true)
})
await t('full review must cover every criterion', async () => {
  assert.match((await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1'] }] }, async () => null)).error, /no member was given: 2/)
})
await t('all pass', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () => ok(['1', '2']))
  assert.equal(r.pass, true)
})
await t('every member runs on opus at xhigh effort', async () => {
  let seen
  await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async (p, o) => { seen = o; return ok(['1', '2']) })
  assert.equal(seen.model, 'opus'); assert.equal(seen.effort, 'xhigh')
})
await t('no dedup: a proven blocking defect is not hidden by an earlier minor lead with the same title', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }, { name: 'b', brief: 'y' }] }, async (p, o) => o.label === 'a'
    ? { ...ok(['1', '2']), findings: [{ criterion: '2', severity: 'minor', proven: false, title: 'Crash export', proof: '-', where: '' }] }
    : { findings: [{ criterion: '2', severity: 'blocking', proven: true, title: 'crash export', proof: 'cmd', where: '' }], environmentProblems: [] })
  assert.equal(r.pass, false); assert.equal(r.open.length, 1); assert.equal(r.minor.length, 1)
  assert.equal(r.criteria.find(c => c.id === '2').status, 'fail')
})
await t('proven defect on an unassigned criterion marks it fail (partial)', async () => {
  const r = await run({ ...base, partialRerun: true, panel: [{ name: 'a', brief: 'x', criteria: ['1'] }] }, async () =>
    ({ ...ok(['1']), findings: [{ criterion: '2', severity: 'major', proven: true, title: 't', proof: 'p', where: '' }] }))
  assert.equal(r.criteria.find(c => c.id === '2').status, 'fail'); assert.equal(r.pass, false)
})
await t('partial rerun can pass on its own scope', async () => {
  const r = await run({ ...base, partialRerun: true, panel: [{ name: 'a', brief: 'x', criteria: ['2'] }] }, async () => ok(['2']))
  assert.equal(r.pass, true); assert.equal(r.allCriteriaPass, false)
})
await t('a thrown agent does not lose the others', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }, { name: 'b', brief: 'y' }] }, async (p, o) => {
    if (o.label === 'b') throw new Error('boom')
    return ok(['1', '2'])
  })
  assert.equal(r.pass, false); assert.equal(r.silent[0].name, 'b'); assert.equal(r.criteria[0].status, 'pass')
})
await t('missing verdict blocks pass', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () => ok(['1']))
  assert.equal(r.pass, false); assert.equal(r.missingVerdicts.length, 1)
})
await t('unproven blocking lead blocks pass', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () =>
    ({ ...ok(['1', '2']), findings: [{ criterion: 'general', severity: 'blocking', proven: false, title: 't', proof: 'try', where: '' }] }))
  assert.equal(r.pass, false); assert.equal(r.blockingLeads.length, 1)
})
await t('member without criteria gets a schema without verdicts', async () => {
  let schema
  await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }, { name: 'b', brief: 'y' }] }, async (p, o) => { if (o.label === 'b') schema = o.schema; return o.label === 'b' ? { findings: [], environmentProblems: [] } : ok(['1', '2']) })
  assert.equal(schema.properties.verdicts, undefined)
})
await t('inline spec: specBrief without specPath is accepted', async () => {
  const { specPath, ...noPath } = base
  let prompt
  const r = await run({ ...noPath, specBrief: 'But : corriger le libellé.', panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async p => { prompt = p; return ok(['1', '2']) })
  assert.equal(r.pass, true); assert.match(prompt, /The spec is inline/)
})
await t('neither specPath nor specBrief refused', async () => {
  const { specPath, ...noPath } = base
  assert.match((await run({ ...noPath, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () => null)).error, /specPath and\/or specBrief/)
})
await t('criterion with one of two reviewers silent is incomplete, not pass', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }, { name: 'b', brief: 'y', criteria: ['1'] }] }, async (p, o) => o.label === 'b' ? null : ok(['1', '2']))
  assert.equal(r.pass, false); assert.equal(r.criteria.find(c => c.id === '1').status, 'incomplete')
})
await t('unproven blocking lead on a criterion makes it incomplete', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () =>
    ({ ...ok(['1', '2']), findings: [{ criterion: '1', severity: 'blocking', proven: false, title: 't', proof: 'try', where: '' }] }))
  assert.equal(r.criteria.find(c => c.id === '1').status, 'incomplete'); assert.equal(r.pass, false)
})
await t('partial rerun without criteria refused', async () => {
  assert.match((await run({ ...base, partialRerun: true, panel: [{ name: 'a', brief: 'x' }] }, async () => null)).error, /cannot pass anything/)
})
await t('malformed answer (no findings array) counts as silent', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () => ({ verdicts: ok(['1', '2']).verdicts }))
  assert.equal(r.pass, false); assert.equal(r.silent[0].error, 'malformed answer')
})
await t('duplicate verdicts: the worst one wins', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () =>
    ({ ...ok(['1', '2']), verdicts: [...ok(['1', '2']).verdicts, { id: '1', verdict: 'fail', proof: 'broken' }] }))
  assert.equal(r.criteria.find(c => c.id === '1').status, 'fail'); assert.equal(r.pass, false)
})
await t('unknown verdict value is treated as unverifiable', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () =>
    ({ ...ok(['1', '2']), verdicts: [{ id: '1', verdict: 'ok', proof: '' }, { id: '2', verdict: 'pass', proof: '' }] }))
  assert.equal(r.criteria.find(c => c.id === '1').status, 'unverifiable'); assert.equal(r.pass, false)
})
await t('invalid inputs refused, not ignored', async () => {
  const P = [{ name: 'a', brief: 'x', criteria: ['1', '2'] }]
  assert.match((await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'], effort: 'high' }] }, async () => null)).error, /remove model and effort/)
  assert.match((await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'], model: 'sonnet' }] }, async () => null)).error, /remove model and effort/)
  assert.match((await run({ ...base, panel: [...P, { name: 'b' }] }, async () => null)).error, /panel\[1\] needs a non-empty name and brief/)
  assert.match((await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: '1' }] }, async () => null)).error, /must be an array/)
  assert.match((await run({ ...base, criteria: [{ id: 'general', text: 'x' }], panel: P }, async () => null)).error, /cannot be "general"/)
  assert.match((await run({ ...base, criteria: [null], panel: P }, async () => null)).error, /criteria\[0\]/)
})
await t('severity "constructor" does not crash and counts as major', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () =>
    ({ ...ok(['1', '2']), findings: [{ criterion: '2', severity: 'constructor', proven: true, title: 't', proof: 'p', where: '' }] }))
  assert.equal(r.open[0].severity, 'major'); assert.equal(r.pass, false)
})
await t('a finding cannot spoof its author', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () =>
    ({ ...ok(['1', '2']), findings: [{ by: 'someone-else', criterion: '2', severity: 'minor', proven: false, title: 't', proof: 'p', where: '' }] }))
  assert.equal(r.minor[0].by, 'a')
})
const F = o => ({ criterion: 'general', severity: 'major', proven: true, title: 't', proof: 'p', where: '', preExisting: false, ...o })
await t('pre-existing defect that breaks no criterion is set apart and does not block', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () =>
    ({ ...ok(['1', '2']), findings: [F({ preExisting: true }), F({ preExisting: true, proven: false }), F({ preExisting: true, severity: 'minor' })] }))
  assert.equal(r.pass, true); assert.equal(r.preExisting.length, 2); assert.equal(r.open.length, 0); assert.equal(r.leads.length, 0); assert.equal(r.minor.length, 1)
})
await t('pre-existing defect on a criterion still blocks', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () =>
    ({ ...ok(['1', '2']), findings: [F({ preExisting: true, criterion: '2' })] }))
  assert.equal(r.pass, false); assert.equal(r.preExisting.length, 0); assert.equal(r.criteria.find(c => c.id === '2').status, 'fail')
})
await t('preExisting must be exactly true to set a defect apart', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () =>
    ({ ...ok(['1', '2']), findings: [F({ preExisting: 'yes' })] }))
  assert.equal(r.pass, false); assert.equal(r.open.length, 1)
})
await t('every member is asked for patterns and preExisting', async () => {
  let prompt, schema
  await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async (p, o) => { prompt = p; schema = o.schema; return ok(['1', '2']) })
  assert.match(prompt, /describe the pattern once/); assert.match(prompt, /REVIEW\.md at its root/); assert.match(prompt, /already there at abc1234/)
  assert.match(prompt, /addressed to the agent that coordinates the spec/); assert.match(prompt, /marked \*relevé\* passes once its value is measured/)
  assert.ok(schema.properties.findings.items.required.includes('preExisting'))
  assert.doesNotMatch(prompt, /re-check after repairs/)
})
await t('re-run after a repair: members get the repair diff and the repaired defects', async () => {
  let prompt
  const r = await run({ ...base, partialRerun: true, reviewedCommit: 'def5678', repaired: [F({ criterion: '2', title: 'Crash export', proof: 'make export', where: 'export.js' }), 'Libellé faux'],
    panel: [{ name: 'a', brief: 'x', criteria: ['2'] }] }, async p => { prompt = p; return ok(['2']) })
  assert.equal(r.pass, true)
  assert.match(prompt, /re-check after repairs/); assert.match(prompt, /diff def5678\.\.HEAD/)
  assert.match(prompt, /- Crash export \(criterion 2\) — export\.js\n  reproduction: make export/); assert.match(prompt, /- Libellé faux/)
})
await t('repair inputs refused when invalid or outside a partial re-run', async () => {
  const P = [{ name: 'a', brief: 'x', criteria: ['1', '2'] }]
  assert.match((await run({ ...base, reviewedCommit: 'def5678', panel: P }, async () => null)).error, /go with partialRerun/)
  assert.match((await run({ ...base, repaired: ['x'], panel: P }, async () => null)).error, /go with partialRerun/)
  assert.match((await run({ ...base, partialRerun: true, reviewedCommit: 'HEAD~1', panel: P }, async () => null)).error, /reviewedCommit must be/)
  assert.match((await run({ ...base, partialRerun: true, repaired: 'x', panel: P }, async () => null)).error, /repaired must be an array/)
  assert.match((await run({ ...base, partialRerun: true, repaired: [{}], panel: P }, async () => null)).error, /repaired\[0\] needs a title/)
})
await t('pre-existing blocking defect (data loss, security) still blocks, proven or not', async () => {
  const P = [{ name: 'a', brief: 'x', criteria: ['1', '2'] }]
  const r = await run({ ...base, panel: P }, async () => ({ ...ok(['1', '2']), findings: [F({ preExisting: true, severity: 'blocking' })] }))
  assert.equal(r.pass, false); assert.equal(r.open.length, 1); assert.equal(r.preExisting.length, 0)
  const l = await run({ ...base, panel: P }, async () => ({ ...ok(['1', '2']), findings: [F({ preExisting: true, severity: 'blocking', proven: false })] }))
  assert.equal(l.pass, false); assert.equal(l.blockingLeads.length, 1)
})
await t('pre-existing with a malformed criterion or severity still blocks', async () => {
  for (const bad of [{ criterion: '99' }, { criterion: '' }, { criterion: 'critère 2' }, { severity: 'grave' }]) {
    const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () => ({ ...ok(['1', '2']), findings: [F({ preExisting: true, ...bad })] }))
    assert.equal(r.pass, false, JSON.stringify(bad)); assert.equal(r.open.length, 1); assert.equal(r.preExisting.length, 0)
  }
})
await t('pre-existing unproven blocking lead on a criterion leaves it incomplete', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () =>
    ({ ...ok(['1', '2']), findings: [F({ preExisting: true, criterion: '1', severity: 'blocking', proven: false })] }))
  assert.equal(r.pass, false); assert.equal(r.blockingLeads.length, 1); assert.equal(r.criteria.find(c => c.id === '1').status, 'incomplete')
})
await t('every member sees the criteria it was not given, and the proof rule for preExisting', async () => {
  const prompts = {}
  await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }, { name: 'b', brief: 'y' }, { name: 'c', brief: 'z', criteria: ['1'] }] },
    async (p, o) => { prompts[o.label] = p; return o.label === 'a' ? ok(['1', '2']) : o.label === 'c' ? ok(['1']) : { findings: [], environmentProblems: [] } })
  assert.doesNotMatch(prompts.a, /other criteria of the spec/)
  assert.match(prompts.b, /other criteria of the spec[^\n]*\n- 1: a\n- 2: b\n/)
  assert.match(prompts.c, /other criteria of the spec[^\n]*\n- 2: b\n/)
  assert.match(prompts.b, /only after you checked it at that commit/); assert.match(prompts.b, /one finding per criterion it breaks/)
})
await t('partial re-run: reviewedCommit alone, repaired alone or neither are accepted', async () => {
  const P = [{ name: 'a', brief: 'x', criteria: ['2'] }]
  let prompt
  const go = async extra => { const r = await run({ ...base, partialRerun: true, ...extra, panel: P }, async p => { prompt = p; return ok(['2']) }); assert.equal(r.pass, true) }
  await go({ reviewedCommit: 'def5678' }); assert.match(prompt, /diff def5678\.\.HEAD/); assert.doesNotMatch(prompt, /defects that were repaired/)
  await go({ repaired: ['Crash export'] }); assert.match(prompt, /- Crash export/); assert.doesNotMatch(prompt, /previous round judged/)
  await go({}); assert.doesNotMatch(prompt, /re-check after repairs/)
})
await t('repaired: empty list outside a partial re-run and untitled entries refused', async () => {
  const P = [{ name: 'a', brief: 'x', criteria: ['1', '2'] }]
  assert.match((await run({ ...base, repaired: [], panel: P }, async () => null)).error, /go with partialRerun/)
  for (const bad of ['   ', null, 42]) assert.match((await run({ ...base, partialRerun: true, repaired: [bad], panel: P }, async () => null)).error, /repaired\[0\] needs a title/)
})
console.log(`${n} tests passed`)
