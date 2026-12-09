export const meta = {
  name: 'review',
  description: 'spec-first review with a panel the caller designs: each member gets the spec, the diff since the spec\'s base commit and its own brief, works in parallel with the others, tries to break the result, and returns findings with proof plus verdicts on the criteria it was given. Returns every finding (none merged away), each criterion\'s status and whether the review passes. It does not repair: the caller fixes, then calls it again with partialRerun: true and only the members to re-run.',
  whenToUse: 'Called by the spec-first skill for every review of a spec, once its work is committed. args: { specPath, projectRoot, baseCommit, criteria: [{ id, text }], panel: [{ name, brief, criteria?: [ids], effort?: "low"|"medium"|"high"|"xhigh"|"max", model? }], specBrief?, workdir?, notesFile?, partialRerun? } with absolute paths. panel: 1 to 8 members, written for this spec; each brief says what to look at and how (criteria to verify live, a user journey, an area of the code, a risk). Omit effort and model to use the defaults; raise effort for a risky or subtle area. partialRerun: true when re-checking repairs with only some members; pass then covers the criteria those members were given.',
  phases: [
    { title: 'Revue', detail: 'the panel the caller wrote, in parallel' },
  ],
}

const MAX_PANEL = 8
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']

let input = args
if (typeof input === 'string') { try { input = JSON.parse(input) } catch (e) { input = null } }
if (!input || typeof input !== 'object' || !input.specPath || !input.projectRoot || !/^[0-9a-f]{7,64}$/i.test(String(input.baseCommit || ''))) {
  return { error: 'Expected { specPath, projectRoot, baseCommit, criteria: [{ id, text }], panel: [{ name, brief, criteria?, effort? }] } with absolute paths; baseCommit: the commit the spec started from.' }
}
const criteria = (Array.isArray(input.criteria) ? input.criteria : []).map((c, i) =>
  typeof c === 'string' ? { id: String(i + 1), text: c } : { id: String(c.id != null ? c.id : i + 1).trim(), text: String(c.text || '') })
if (!criteria.length) return { error: 'args.criteria is empty: pass the spec\'s criteria.' }
const ids = criteria.map(c => c.id)
if (new Set(ids).size !== ids.length) return { error: 'criteria ids must be unique.' }
const panel = Array.isArray(input.panel) ? input.panel.filter(p => p && p.name && p.brief) : []
if (!panel.length) return { error: 'args.panel is empty: write at least one member { name, brief } for this spec.' }
if (panel.length > MAX_PANEL) return { error: `panel has ${panel.length} members; the limit is ${MAX_PANEL}. Merge overlapping briefs.` }
const names = panel.map(p => String(p.name))
if (new Set(names).size !== names.length) return { error: 'panel member names must be unique.' }
const unknown = panel.flatMap(p => (p.criteria || []).map(x => String(x).trim())).filter(id => !ids.includes(id))
if (unknown.length) return { error: `panel criteria not in args.criteria: ${[...new Set(unknown)].join(', ')}.` }
const partial = input.partialRerun === true
const assigned = new Set(panel.flatMap(p => (p.criteria || []).map(x => String(x).trim())))
if (!partial) {
  const uncovered = ids.filter(id => !assigned.has(id))
  if (uncovered.length) return { error: `criteria no member was given: ${uncovered.join(', ')}. Every criterion needs at least one member on a full review.` }
}

const root = String(input.projectRoot).replace(/\/+$/, '')
const workdir = String(input.workdir || root).replace(/\/+$/, '')
const q = s => `'${String(s).replace(/'/g, `'\\''`)}'`
const brief = String(input.specBrief || '').trim()
const specLine = brief
  ? `The spec is ${input.specPath}; its goal, realistic use, out-of-scope list and limits:\n<spec_brief>\n${brief}\n</spec_brief>`
  : `The spec is ${input.specPath}; read it first.`
const notesLine = input.notesFile ? `\nNotes written during the work, to use as leads: ${input.notesFile}.` : ''

const finding = {
  type: 'object',
  properties: {
    criterion: { type: 'string', enum: [...ids, 'general'], description: 'the criterion id it breaks, or "general"' },
    severity: { type: 'string', enum: ['blocking', 'major', 'minor'], description: 'blocking: a criterion does not hold, data loss, a security hole; major: real harm in the realistic use; minor: everything else' },
    proven: { type: 'boolean', description: 'true when you reproduced it' },
    title: { type: 'string', description: 'one line, in French' },
    proof: { type: 'string', description: 'the reproduction: command and decisive output, or steps and what you observed; for an unproven lead, the scenario to try. Only the decisive lines, not whole logs.' },
    where: { type: 'string', description: 'file and function when known, else empty' },
  },
  required: ['criterion', 'severity', 'proven', 'title', 'proof', 'where'],
}
const schemaFor = cids => {
  const properties = {
    findings: { type: 'array', items: finding },
    environmentProblems: { type: 'array', items: { type: 'string' }, description: 'anything about the task or environment that got in your way: a missing file, a credential that fails, a tool that fails silently; empty when none' },
  }
  if (cids.length) {
    properties.verdicts = {
      type: 'array',
      description: `exactly one per criterion you were given: ${cids.join(', ')}`,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: cids },
          verdict: { type: 'string', enum: ['pass', 'fail', 'unverifiable'] },
          proof: { type: 'string', description: 'what you ran and observed' },
        },
        required: ['id', 'verdict', 'proof'],
      },
    }
  }
  return { type: 'object', properties, required: Object.keys(properties) }
}

const runs = panel.map(async m => {
  const cids = (m.criteria || []).map(x => String(x).trim())
  const effort = EFFORTS.includes(m.effort) ? m.effort : undefined
  const crit = criteria.filter(c => cids.includes(c.id)).map(c => `- ${c.id}: ${c.text}`).join('\n')
  const prompt = `You are reviewing finished work, independently: you did not write it, and other reviewers are working at the same time without seeing you.
${specLine}${notesLine}
The work is in ${q(workdir)}; its changes are \`git -C ${q(workdir)} diff ${input.baseCommit}..HEAD\` and \`git -C ${q(workdir)} log ${input.baseCommit}..HEAD\`.
Your brief: ${m.brief}
${crit ? `Give a verdict on each of these criteria, checked on the real result (run it, drive it, measure it), not by reading the code alone:\n${crit}\n` : ''}Report defects you can reproduce, with the reproduction. A suspicion you cannot reproduce is a finding with proven: false and the scenario to try. Do not modify files tracked by git; use your own ports and a scratch folder if you start the result. Answer in French in the text fields.`
  const opts = { schema: schemaFor(cids), phase: 'Revue', label: effort ? `${m.name} (${effort})` : m.name }
  if (m.model) opts.model = m.model
  if (effort) opts.effort = effort
  try {
    const r = await agent(prompt, opts)
    if (!r) log(`${m.name} : pas de réponse`)
    return { name: m.name, cids, result: r || null, error: r ? null : 'no answer' }
  } catch (err) {
    log(`${m.name} : erreur (${err && err.message ? err.message : err})`)
    return { name: m.name, cids, result: null, error: String(err && err.message ? err.message : err) }
  }
})
const settled = await Promise.allSettled(runs)
const results = settled.map((s, i) => s.status === 'fulfilled' ? s.value
  : { name: panel[i].name, cids: (panel[i].criteria || []).map(String), result: null, error: String(s.reason) })

const SEV = { blocking: 0, major: 1, minor: 2 }
const silent = results.filter(x => !x.result).map(x => ({ name: x.name, error: x.error }))
const verdicts = {}
const missingVerdicts = []
const findings = []
const environment = []
for (const { name, cids, result } of results) {
  if (!result) continue
  const got = new Set()
  for (const v of Array.isArray(result.verdicts) ? result.verdicts : []) {
    const id = v && String(v.id).trim()
    if (!cids.includes(id) || got.has(id)) continue
    got.add(id)
    ;(verdicts[id] = verdicts[id] || []).push({ by: name, verdict: v.verdict, proof: v.proof })
  }
  for (const id of cids) if (!got.has(id)) missingVerdicts.push({ by: name, criterion: id })
  for (const f of Array.isArray(result.findings) ? result.findings : []) {
    if (!f || typeof f !== 'object') continue
    const criterion = ids.includes(String(f.criterion).trim()) ? String(f.criterion).trim() : 'general'
    const severity = f.severity in SEV ? f.severity : 'major'
    findings.push({ by: name, ...f, criterion, severity, proven: f.proven === true })
  }
  for (const e of Array.isArray(result.environmentProblems) ? result.environmentProblems : []) {
    if (e) environment.push({ by: name, problem: String(e) })
  }
}
findings.sort((a, b) => (SEV[a.severity] - SEV[b.severity]) || (Number(b.proven) - Number(a.proven)))

const criteriaStatus = criteria.map(c => {
  const vs = verdicts[c.id] || []
  const failing = findings.some(f => f.criterion === c.id && f.proven && f.severity !== 'minor')
  const status = failing || vs.some(v => v.verdict === 'fail') ? 'fail'
    : !vs.length ? 'not-checked'
    : vs.every(v => v.verdict === 'pass') ? 'pass' : 'unverifiable'
  return { id: c.id, text: c.text, status, by: vs }
})
const open = findings.filter(f => f.proven && f.severity !== 'minor')
const blockingLeads = findings.filter(f => !f.proven && f.severity === 'blocking')
const scope = partial ? criteriaStatus.filter(c => assigned.has(c.id)) : criteriaStatus
const allCriteriaPass = criteriaStatus.every(c => c.status === 'pass')
const pass = !silent.length && !missingVerdicts.length && !open.length && !blockingLeads.length
  && scope.every(c => c.status === 'pass')

const why = []
if (silent.length) why.push(`${silent.length} membre(s) sans réponse : relancer ceux-là seulement, avec partialRerun: true`)
if (missingVerdicts.length) why.push(`${missingVerdicts.length} verdict(s) manquant(s)`)
if (open.length) why.push(`${open.length} défaut(s) prouvé(s) bloquant(s) ou majeur(s)`)
if (blockingLeads.length) why.push(`${blockingLeads.length} piste(s) bloquante(s) non prouvée(s) : à essayer`)
const notPass = scope.filter(c => c.status !== 'pass').map(c => `${c.id} (${c.status})`)
if (notPass.length) why.push(`critères non validés : ${notPass.join(', ')}`)

return {
  pass,
  partialRerun: partial,
  allCriteriaPass,
  why,
  criteria: criteriaStatus,
  open,
  blockingLeads,
  leads: findings.filter(f => !f.proven && f.severity === 'major'),
  minor: findings.filter(f => f.severity === 'minor'),
  environment,
  missingVerdicts,
  silent,
}
