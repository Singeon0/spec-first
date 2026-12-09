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
  const panel = Array.from({ length: 9 }, (_, i) => ({ name: `m${i}`, brief: 'x', criteria: ['1', '2'] }))
  assert.match((await run({ ...base, panel }, async () => null)).error, /limit is 8/)
})
await t('full review must cover every criterion', async () => {
  assert.match((await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1'] }] }, async () => null)).error, /no member was given: 2/)
})
await t('all pass', async () => {
  const r = await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async () => ok(['1', '2']))
  assert.equal(r.pass, true)
})
await t('no forced model or effort', async () => {
  let seen
  await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'] }] }, async (p, o) => { seen = o; return ok(['1', '2']) })
  assert.equal(seen.model, undefined); assert.equal(seen.effort, undefined)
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
  assert.match((await run({ ...base, panel: [{ name: 'a', brief: 'x', criteria: ['1', '2'], effort: 'hihg' }] }, async () => null)).error, /effort "hihg" is invalid/)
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
console.log(`${n} tests passed`)
