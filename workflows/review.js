export const meta = {
  name: 'review',
  description: 'spec-first review with a panel the caller designs: each member gets the spec, the diff since the spec\'s base commit and its own brief, works in parallel with the others, tries to break the result, and returns findings with proof. Returns every finding, duplicates grouped, plus each member\'s verdict on the criteria it was given. It does not repair: the caller fixes and calls it again with the members that found the defects.',
  whenToUse: 'Called by the spec-first skill when the work of a spec is finished and committed, to get an independent check from several reviewers or testers at once. args: { specPath, projectRoot, baseCommit, criteria: [{ id, text }], panel: [{ name, brief, criteria?: [ids], effort?: "high"|"xhigh"|"max", model? }], specBrief?, workdir?, notesFile? } with absolute paths. panel: one entry per independent reviewer or tester, written by the caller for this spec — what it should look at and how (a set of criteria to verify live, a user journey, an area of the code, a risk); criteria: the ids it must give a verdict on (omitted: none, it reports findings only). workdir: where the result lives (default projectRoot). notesFile: the spec\'s notes file, read as leads.',
  phases: [
    { title: 'Revue', detail: 'the panel the caller wrote, in parallel' },
  ],
}

let input = args
if (typeof input === 'string') { try { input = JSON.parse(input) } catch (e) { input = null } }
if (!input || typeof input !== 'object' || !input.specPath || !input.projectRoot || !/^[0-9a-f]{7,64}$/i.test(String(input.baseCommit || ''))) {
  return { error: 'Expected { specPath, projectRoot, baseCommit, criteria: [{ id, text }], panel: [{ name, brief, criteria?, effort? }] } with absolute paths; baseCommit: the commit the spec started from.' }
}
const criteria = (Array.isArray(input.criteria) ? input.criteria : []).map((c, i) =>
  typeof c === 'string' ? { id: String(i + 1), text: c } : { id: String(c.id != null ? c.id : i + 1), text: String(c.text || '') })
const ids = criteria.map(c => c.id)
const panel = Array.isArray(input.panel) ? input.panel.filter(p => p && p.name && p.brief) : []
if (!panel.length) return { error: 'args.panel is empty: write at least one member { name, brief } for this spec.' }
const unknown = panel.flatMap(p => (p.criteria || []).map(String)).filter(id => !ids.includes(id))
if (unknown.length) return { error: `panel criteria not in args.criteria: ${[...new Set(unknown)].join(', ')}.` }
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']

const root = String(input.projectRoot).replace(/\/+$/, '')
const workdir = String(input.workdir || root).replace(/\/+$/, '')
const brief = String(input.specBrief || '').trim()
const specLine = brief
  ? `The spec is ${input.specPath}; its goal, realistic use, out-of-scope list and limits:\n<spec_brief>\n${brief}\n</spec_brief>`
  : `The spec is ${input.specPath}; read it first.`
const notesLine = input.notesFile ? `\nNotes written during the work, to use as leads: ${input.notesFile}.` : ''

const finding = {
  type: 'object',
  properties: {
    criterion: { type: 'string', description: 'the criterion id it breaks, or "general"' },
    severity: { type: 'string', enum: ['blocking', 'major', 'minor'], description: 'blocking: a criterion does not hold, data loss, a security hole; major: real harm in the realistic use; minor: everything else' },
    proven: { type: 'boolean', description: 'true when you reproduced it' },
    title: { type: 'string', description: 'one line, in French' },
    proof: { type: 'string', description: 'the reproduction: command and decisive output, or steps and what you observed; for an unproven lead, the scenario to try. Under 600 characters.' },
    where: { type: 'string', description: 'file and function when known' },
  },
  required: ['criterion', 'severity', 'proven', 'title', 'proof'],
}
const schemaFor = cids => ({
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      description: cids.length ? `one per criterion you were given: ${cids.join(', ')}` : 'empty: you were given no criterion to rule on',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: cids.length ? cids : ['none'] },
          verdict: { type: 'string', enum: ['pass', 'fail', 'unverifiable'] },
          proof: { type: 'string', description: 'what you ran and observed, under 600 characters' },
        },
        required: ['id', 'verdict', 'proof'],
      },
    },
    findings: { type: 'array', items: finding },
    environmentProblems: { type: 'array', items: { type: 'string' }, description: 'anything about the task or environment that got in your way: a missing file, a credential that fails, a tool that fails silently' },
  },
  required: ['verdicts', 'findings'],
})

const runs = panel.map(async m => {
  const cids = (m.criteria || []).map(String)
  const effort = EFFORTS.includes(m.effort) ? m.effort : 'high'
  const crit = criteria.filter(c => cids.includes(c.id)).map(c => `- ${c.id}: ${c.text}`).join('\n')
  const prompt = `You are reviewing finished work, independently: you did not write it, and other reviewers are working at the same time without seeing you.
${specLine}${notesLine}
The work is in ${workdir}; its changes are \`git -C ${workdir} diff ${input.baseCommit}..HEAD\` and \`git -C ${workdir} log ${input.baseCommit}..HEAD\`.
Your brief: ${m.brief}
${crit ? `Give a verdict on these criteria, checked on the real result (run it, drive it, measure it), not by reading the code alone:\n${crit}\n` : ''}Report defects you can reproduce, with the reproduction. A suspicion you cannot reproduce is a finding with proven: false and the scenario to try. Do not modify files tracked by git; use your own ports and a scratch folder if you start the result. Answer in French in the text fields.`
  const r = await agent(prompt, { model: m.model || 'opus', effort, schema: schemaFor(cids), phase: 'Revue', label: `${m.name} (${effort})` })
  if (!r) log(`${m.name} : pas de réponse`)
  return { name: m.name, result: r }
})
const results = await Promise.all(runs)

const silent = results.filter(x => !x.result).map(x => x.name)
const verdicts = {}
const findings = []
const environment = []
for (const { name, result } of results) {
  if (!result) continue
  for (const v of result.verdicts || []) {
    if (!ids.includes(String(v.id))) continue
    ;(verdicts[v.id] = verdicts[v.id] || []).push({ by: name, verdict: v.verdict, proof: v.proof })
  }
  for (const f of result.findings || []) findings.push({ by: name, ...f })
  for (const e of result.environmentProblems || []) environment.push({ by: name, problem: e })
}
const key = f => `${f.criterion}|${String(f.title || '').toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, ' ').trim()}`
const grouped = []
const seen = new Map()
for (const f of findings) {
  const k = key(f)
  if (seen.has(k)) { seen.get(k).alsoBy.push(f.by); continue }
  const g = { ...f, alsoBy: [] }
  seen.set(k, g)
  grouped.push(g)
}
const rank = { blocking: 0, major: 1, minor: 2 }
grouped.sort((a, b) => (rank[a.severity] - rank[b.severity]) || (Number(b.proven) - Number(a.proven)))

const criteriaStatus = criteria.map(c => {
  const vs = verdicts[c.id] || []
  const failing = grouped.some(f => f.criterion === c.id && f.proven && f.severity !== 'minor')
  const status = !vs.length ? 'not-checked'
    : failing || vs.some(v => v.verdict === 'fail') ? 'fail'
    : vs.every(v => v.verdict === 'pass') ? 'pass' : 'unverifiable'
  return { id: c.id, status, by: vs }
})
const open = grouped.filter(f => f.proven && f.severity !== 'minor')
const pass = !silent.length && !open.length && criteriaStatus.every(c => c.status === 'pass')

return {
  pass,
  criteria: criteriaStatus,
  open,
  leads: grouped.filter(f => !f.proven && f.severity !== 'minor'),
  minor: grouped.filter(f => f.severity === 'minor'),
  environment,
  silent,
  note: silent.length ? 'Some members did not answer: call again with those members only.' : undefined,
}
