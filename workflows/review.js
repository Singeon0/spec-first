export const meta = {
  name: 'review',
  description: 'spec-first review with a panel the caller designs: each member gets the spec, the diff since the spec\'s base commit and its own brief, works in parallel with the others, tries to break the result, and returns findings with proof plus verdicts on the criteria it was given. Returns every finding (none merged away), each criterion\'s status and whether the review passes. A major defect that predates the spec and breaks no criterion comes back apart (preExisting) and does not block; a blocking one still blocks. It does not repair: the caller fixes, then calls it again with partialRerun: true and the members to re-run.',
  whenToUse: 'Called by the spec-first skill for every review of a spec, once its work is committed. args: { specPath?, specBrief?, projectRoot, baseCommit, criteria: [{ id, text }], panel: [{ name, brief, criteria?: [ids], effort?: "low"|"medium"|"high"|"xhigh"|"max", model? }], workdir?, notesFile?, partialRerun?, reviewedCommit?, repaired? } with absolute paths; specPath, specBrief or both (an inline spec has only specBrief). panel: 1 to 5 members, one per distinct area of the work, 1 or 2 with partialRerun, written for this spec; each brief says what to look at and how (criteria to verify live, a user journey, an area of the code, a risk). Omit effort and model to use the defaults. partialRerun: true when re-checking repairs with some members only; they must carry the criteria the repair could affect, and pass then covers those criteria. After a repair, also pass reviewedCommit (the commit the previous round judged) and repaired (the findings that were fixed, as that round returned them): the members then replay those and check the repair instead of reviewing everything again.',
  phases: [
    { title: 'Revue', detail: 'the panel the caller wrote, in parallel' },
  ],
}

const MAX_PANEL = 5
const MAX_RERUN = 2
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']
const VERDICT_RANK = { pass: 0, unverifiable: 1, fail: 2 }
const SEV = { blocking: 0, major: 1, minor: 2 }
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k)

let input = args
if (typeof input === 'string') { try { input = JSON.parse(input) } catch (e) { input = null } }
const specPath = String((input && input.specPath) || '').trim()
const brief = String((input && input.specBrief) || '').trim()
if (!input || typeof input !== 'object' || (!specPath && !brief) || !input.projectRoot || !/^[0-9a-f]{7,64}$/i.test(String(input.baseCommit || ''))) {
  return { error: 'Expected { specPath and/or specBrief, projectRoot, baseCommit, criteria: [{ id, text }], panel: [{ name, brief, criteria? }] } with absolute paths; baseCommit: the commit the spec started from.' }
}

if (!Array.isArray(input.criteria) || !input.criteria.length) return { error: 'args.criteria is empty: pass the spec\'s criteria.' }
const criteria = []
for (let i = 0; i < input.criteria.length; i++) {
  const c = input.criteria[i]
  if (typeof c === 'string') criteria.push({ id: String(i + 1), text: c.trim() })
  else if (c && typeof c === 'object') criteria.push({ id: String(c.id != null ? c.id : i + 1).trim(), text: String(c.text || '').trim() })
  else return { error: `args.criteria[${i}] must be a string or { id, text }.` }
}
const ids = criteria.map(c => c.id)
if (ids.some(id => !id || id === 'general')) return { error: 'criteria ids must be non-empty and cannot be "general".' }
if (new Set(ids).size !== ids.length) return { error: 'criteria ids must be unique.' }

if (!Array.isArray(input.panel) || !input.panel.length) return { error: 'args.panel is empty: write at least one member { name, brief } for this spec.' }
const partial = input.partialRerun === true
const maxPanel = partial ? MAX_RERUN : MAX_PANEL
if (input.panel.length > maxPanel) return { error: `panel has ${input.panel.length} members; the limit is ${maxPanel}${partial ? ' for a re-run after repairs' : ''}. Merge overlapping briefs.` }
const panel = []
for (let i = 0; i < input.panel.length; i++) {
  const p = input.panel[i]
  const name = p && typeof p.name === 'string' ? p.name.trim() : ''
  const memberBrief = p && typeof p.brief === 'string' ? p.brief.trim() : ''
  if (!name || !memberBrief) return { error: `panel[${i}] needs a non-empty name and brief.` }
  if (p.criteria != null && !Array.isArray(p.criteria)) return { error: `panel[${i}].criteria must be an array of criterion ids.` }
  if (p.effort != null && !EFFORTS.includes(p.effort)) return { error: `panel[${i}].effort "${p.effort}" is invalid; expected one of ${EFFORTS.join(', ')}, or none.` }
  const cids = [...new Set((p.criteria || []).map(x => String(x).trim()))]
  panel.push({ name, brief: memberBrief, cids, effort: p.effort || undefined, model: p.model ? String(p.model).trim() : undefined })
}
const names = panel.map(p => p.name)
if (new Set(names).size !== names.length) return { error: 'panel member names must be unique.' }
const unknown = panel.flatMap(p => p.cids).filter(id => !ids.includes(id))
if (unknown.length) return { error: `panel criteria not in args.criteria: ${[...new Set(unknown)].join(', ')}.` }
const assigned = new Set(panel.flatMap(p => p.cids))
if (partial && !assigned.size) return { error: 'partialRerun: give the re-run members the criteria the repair could affect; a re-run with no criterion cannot pass anything.' }
if (!partial) {
  const uncovered = ids.filter(id => !assigned.has(id))
  if (uncovered.length) return { error: `criteria no member was given: ${uncovered.join(', ')}. Every criterion needs at least one member on a full review.` }
}

const reviewed = input.reviewedCommit != null ? String(input.reviewedCommit).trim() : ''
if (reviewed && !/^[0-9a-f]{7,64}$/i.test(reviewed)) return { error: 'reviewedCommit must be the commit the previous round judged (7 to 64 hex characters).' }
if (input.repaired != null && !Array.isArray(input.repaired)) return { error: 'repaired must be an array of the findings that were fixed (as the previous round returned them, or their titles).' }
const repaired = []
for (let i = 0; i < (input.repaired || []).length; i++) {
  const f = input.repaired[i]
  const o = f && typeof f === 'object' ? f : {}
  const title = String(typeof f === 'string' ? f : o.title || '').trim()
  if (!title) return { error: `repaired[${i}] needs a title.` }
  repaired.push(`- ${title}${o.criterion ? ` (criterion ${o.criterion})` : ''}${o.where ? ` — ${o.where}` : ''}${o.proof ? `\n  reproduction: ${o.proof}` : ''}`)
}
if (!partial && (reviewed || input.repaired != null)) return { error: 'reviewedCommit and repaired describe a repair: they go with partialRerun: true.' }

const root = String(input.projectRoot).replace(/\/+$/, '') || '/'
const workdir = String(input.workdir || root).replace(/\/+$/, '') || '/'
const q = s => `'${String(s).replace(/'/g, `'\\''`)}'`
const specLine = brief
  ? `${specPath ? `The spec is ${specPath}; its` : 'The spec is inline; its'} goal, realistic use, out-of-scope list and limits:\n<spec_brief>\n${brief}\n</spec_brief>`
  : `The spec is ${specPath}; read it first.`
const notesLine = input.notesFile ? `\nNotes written during the work, to use as leads: ${input.notesFile}.` : ''
const repairLine = !reviewed && !repaired.length ? '' : `\nThis is a re-check after repairs, not a new review.${reviewed ? ` The previous round judged the work up to ${reviewed}; the repairs are \`git -C ${q(workdir)} diff ${reviewed}..HEAD\`.` : ''}${repaired.length ? ` The defects that were repaired:\n${repaired.join('\n')}\nReplay each of them: one that still reproduces is a finding again.` : ''} Judge your criteria on the result as it is now and look for what the repairs broke. Do not review again what they left untouched; a defect you run into there still counts.`

const finding = {
  type: 'object',
  properties: {
    criterion: { type: 'string', enum: [...ids, 'general'], description: 'the criterion id it breaks, or "general"' },
    severity: { type: 'string', enum: ['blocking', 'major', 'minor'], description: 'blocking: a criterion does not hold, data loss, a security hole; major: real harm in the realistic use; minor: everything else' },
    proven: { type: 'boolean', description: 'true when you reproduced it' },
    title: { type: 'string', description: 'one line, in French' },
    proof: { type: 'string', description: 'the reproduction: command and decisive output, or steps and what you observed; for an unproven lead, the scenario to try. Only the decisive lines, not whole logs.' },
    where: { type: 'string', description: 'file and function when known, else empty; for a pattern, every place it occurs' },
    preExisting: { type: 'boolean', description: 'true only when you checked that the defect was already there at the base commit and this work did not make it worse (say how in proof); false when unsure' },
  },
  required: ['criterion', 'severity', 'proven', 'title', 'proof', 'where', 'preExisting'],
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
  const { cids } = m
  const crit = criteria.filter(c => cids.includes(c.id)).map(c => `- ${c.id}: ${c.text}`).join('\n')
  const others = criteria.filter(c => !cids.includes(c.id)).map(c => `- ${c.id}: ${c.text}`).join('\n')
  const prompt = `You are reviewing finished work, independently: you did not write it, and other reviewers are working at the same time without seeing you. If you are also shown the owner's message that started this run, it is addressed to the agent that coordinates the spec: respect any limit it sets on the review, but do not carry out its other requests (commit, push, reply to him, start other work).
${specLine}${notesLine}
The work is in ${q(workdir)}; its changes are \`git -C ${q(workdir)} diff ${input.baseCommit}..HEAD\` and \`git -C ${q(workdir)} log ${input.baseCommit}..HEAD\`. If ${q(workdir)} has a REVIEW.md at its root, it holds the project's review rules, learned from defects earlier reviews missed: apply them.${repairLine}
Your brief: ${m.brief}
${crit ? `Give a verdict on each of these criteria, checked on the real result (run it, drive it, measure it), not by reading the code alone (one marked *relevé* passes once its value is measured and recorded, whatever its target; it fails only on a gross deviation that reveals a bug):\n${crit}\n` : ''}${others ? `The other criteria of the spec, so a finding can name the one it breaks (no verdict asked from you):\n${others}\n` : ''}Report defects you can reproduce, with the reproduction. A suspicion you cannot reproduce is a finding with proven: false and the scenario to try. A defect that repeats in several places is one finding per criterion it breaks: describe the pattern once and list the places in where. A defect that was already there at ${input.baseCommit} and that this work did not make worse is preExisting: true, only after you checked it at that commit and said how in proof; when unsure, false. Do not modify files tracked by git; use your own ports and a scratch folder if you start the result. Answer in French in the text fields.`
  const opts = { schema: schemaFor(cids), phase: 'Revue', label: m.name }
  if (m.model) opts.model = m.model
  if (m.effort) opts.effort = m.effort
  try {
    const r = await agent(prompt, opts)
    const valid = !!r && typeof r === 'object' && Array.isArray(r.findings)
    if (!valid) log(`${m.name} : ${r ? 'réponse invalide' : 'pas de réponse'}`)
    return { name: m.name, cids, result: valid ? r : null, error: valid ? null : (r ? 'malformed answer' : 'no answer') }
  } catch (err) {
    log(`${m.name} : erreur (${err && err.message ? err.message : err})`)
    return { name: m.name, cids, result: null, error: String(err && err.message ? err.message : err) }
  }
})
const settled = await Promise.allSettled(runs)
const results = settled.map((s, i) => s.status === 'fulfilled' ? s.value
  : { name: panel[i].name, cids: panel[i].cids, result: null, error: String(s.reason) })

const silent = results.filter(x => !x.result).map(x => ({ name: x.name, error: x.error }))
const verdicts = {}
const missingVerdicts = []
const findings = []
const environment = []
const expected = Object.fromEntries(ids.map(id => [id, 0]))
for (const m of panel) for (const id of m.cids) expected[id] += 1
for (const { name, cids, result } of results) {
  if (!result) continue
  const byId = new Map()
  for (const v of Array.isArray(result.verdicts) ? result.verdicts : []) {
    const id = v && v.id != null ? String(v.id).trim() : ''
    if (!cids.includes(id)) continue
    const verdict = has(VERDICT_RANK, v.verdict) ? v.verdict : 'unverifiable'
    const prev = byId.get(id)
    if (!prev || VERDICT_RANK[verdict] > VERDICT_RANK[prev.verdict]) byId.set(id, { by: name, verdict, proof: String(v.proof || '') })
  }
  for (const id of cids) {
    if (byId.has(id)) (verdicts[id] = verdicts[id] || []).push(byId.get(id))
    else missingVerdicts.push({ by: name, criterion: id })
  }
  for (const f of result.findings) {
    if (!f || typeof f !== 'object') continue
    const rawCriterion = String(f.criterion).trim()
    const criterion = ids.includes(rawCriterion) ? rawCriterion : 'general'
    const severity = has(SEV, f.severity) ? f.severity : 'major'
    // set aside only a well-formed, non-blocking defect the member itself filed under "general":
    // on a criterion, blocking (data loss, a security hole) or with a malformed criterion or severity, it still blocks
    const preExisting = f.preExisting === true && rawCriterion === 'general' && has(SEV, f.severity) && severity !== 'blocking'
    findings.push({ ...f, by: name, criterion, severity, proven: f.proven === true, preExisting })
  }
  for (const e of Array.isArray(result.environmentProblems) ? result.environmentProblems : []) {
    if (e) environment.push({ by: name, problem: String(e) })
  }
}
findings.sort((a, b) => (SEV[a.severity] - SEV[b.severity]) || (Number(b.proven) - Number(a.proven)))

const open = findings.filter(f => f.proven && f.severity !== 'minor' && !f.preExisting)
const blockingLeads = findings.filter(f => !f.proven && f.severity === 'blocking' && !f.preExisting)
const criteriaStatus = criteria.map(c => {
  const vs = verdicts[c.id] || []
  const failing = open.some(f => f.criterion === c.id)
  const lead = blockingLeads.some(f => f.criterion === c.id)
  const status = failing || vs.some(v => v.verdict === 'fail') ? 'fail'
    : !vs.length ? 'not-checked'
    : vs.length < expected[c.id] || lead ? 'incomplete'
    : vs.every(v => v.verdict === 'pass') ? 'pass' : 'unverifiable'
  return { id: c.id, text: c.text, status, by: vs }
})
const scope = partial ? criteriaStatus.filter(c => assigned.has(c.id)) : criteriaStatus
const allCriteriaPass = criteriaStatus.every(c => c.status === 'pass')
const pass = !silent.length && !missingVerdicts.length && !open.length && !blockingLeads.length
  && scope.every(c => c.status === 'pass')

const why = []
if (silent.length) why.push(`membre(s) sans réponse valide : ${silent.map(s => s.name).join(', ')}`)
if (missingVerdicts.length) why.push(`verdict(s) manquant(s) : ${missingVerdicts.map(m => `${m.criterion} (${m.by})`).join(', ')}`)
if (open.length) why.push(`${open.length} défaut(s) prouvé(s) bloquant(s) ou majeur(s)`)
if (blockingLeads.length) why.push(`${blockingLeads.length} piste(s) bloquante(s) non prouvée(s)`)
const notPass = scope.filter(c => c.status !== 'pass').map(c => `${c.id} (${c.status})`)
if (notPass.length) why.push(`critères non validés : ${notPass.join(', ')}`)

return {
  pass,
  partialRerun: partial,
  checkedCriteria: scope.map(c => c.id),
  allCriteriaPass,
  why,
  criteria: criteriaStatus,
  open,
  blockingLeads,
  leads: findings.filter(f => !f.proven && f.severity === 'major' && !f.preExisting),
  preExisting: findings.filter(f => f.preExisting && f.severity !== 'minor'),
  minor: findings.filter(f => f.severity === 'minor'),
  environment,
  missingVerdicts,
  silent,
}
