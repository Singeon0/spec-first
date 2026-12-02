// 1.16.0 (2/12/2026) — the spec's shared notes. Measured on the QualiSpectra sprint7-demo session: at least 4 of
// the 7 defects the last review repaired were already in notes written during the run, read by nobody before
// the review. One file per spec: the developers write in it and read it as they start, the review's reviewers
// take its lines as leads, and a line starting with IMPORTANT: wakes the orchestrator (scripts/watch-notes,
// run by the plugin as a monitor).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync, mkdirSync, statSync, rmSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const here = new URL('.', import.meta.url).pathname
const root = new URL('..', import.meta.url).pathname
const tmp = mkdtempSync(join(tmpdir(), 'sf-notes-'))
const fixture = kind => JSON.parse(readFileSync(`${here}fixtures/${kind}-qualispectra-sprint6.json`, 'utf8'))
const play = (kind, args, ...flags) => {
  const f = join(tmp, `${kind}-${Math.random().toString(36).slice(2)}.json`)
  writeFileSync(f, JSON.stringify(args))
  const m = JSON.parse(execFileSync('node', [`${here}measure.mjs`, kind, f, '--prompts', ...flags], { encoding: 'utf8', maxBuffer: 1 << 28 }))
  assert.equal(m.error, undefined, m.error)
  return m
}
const RUN = fixture('run'), REVIEW = fixture('review')
const slug = p => p.split('/').pop().replace(/\.md$/i, '').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
const notesOf = a => `${a.projectRoot.replace(/\/+$/, '')}/.spec-first/notes/${slug(a.specPath)}.md`

test('run: every developer reads the shared notes and knows how to add a line', () => {
  for (const flags of [[], ['--reject']]) {
    const devs = play('run', RUN, ...flags).calls.filter(c => c.phase === 'Développement')
    assert.ok(devs.length > 0)
    for (const c of devs) {
      assert.ok(c.prompt.includes(`Shared notes of this spec: ${notesOf(RUN)}`), c.label)
      assert.ok(c.prompt.includes('Before you start, read it if it exists'), c.label)
      assert.ok(c.prompt.includes(`>> ${notesOf(RUN)}`), c.label)
      assert.match(c.prompt, /"NOTE: \[critères [^\]]+\]/, c.label)
      assert.ok(c.prompt.includes('"IMPORTANT:" instead of "NOTE:" only when work in progress elsewhere'), c.label)
      assert.ok(c.prompt.includes('Three lines at most'), c.label)
      assert.ok(c.prompt.includes('A note stops nothing'), c.label)
    }
  }
})

test('run: the note names the criteria of the developer who writes it', () => {
  const devs = play('run', RUN).calls.filter(c => c.phase === 'Développement')
  for (const c of devs) {
    const own = [...c.prompt.split('Your criteria:')[1].split('</criteria>')[0].matchAll(/<criterion id="([^"]+)"/g)].map(m => m[1])
    assert.ok(own.length > 0, c.label)
    assert.ok(c.prompt.includes(`"NOTE: [critères ${own.join(', ')}]`), c.label)
  }
})

test('run: only developers are asked to write notes — fusions, the critic, the inventory and the suite are not', () => {
  const others = play('run', RUN, '--reject').calls.filter(c => c.phase !== 'Développement')
  assert.ok(others.length > 0)
  for (const c of others) assert.ok(!c.prompt.includes('Shared notes of this spec'), c.label)
})

test('run: the report names the notes file and the wake prefix', () => {
  assert.ok(play('run', RUN).resultKeys.includes('notes'))
  const src = readFileSync(`${root}workflows/run.js`, 'utf8')
  assert.match(src, /notes: \{ file: SHARED_NOTES, wake: IMPORTANT \}/)
  assert.match(src, /Notes partagées : \$\{SHARED_NOTES\}/)
})

test('review: the reviewers take the notes as leads, at the path the run writes to; the testers do not', () => {
  const sameSpec = { ...REVIEW, specPath: RUN.specPath, projectRoot: RUN.projectRoot }
  const calls = play('review', sameSpec).calls
  const reviewers = calls.filter(c => c.label.startsWith('Relecteur'))
  assert.equal(reviewers.length, 6)
  for (const c of reviewers) {
    assert.ok(c.prompt.includes(`Notes the developers left during the runs: ${notesOf(RUN)} — read it if it exists`), c.label)
    assert.ok(c.prompt.includes('is a lead, never a proof'), c.label)
  }
  for (const c of calls.filter(c => !c.label.startsWith('Relecteur'))) assert.ok(!c.prompt.includes('Notes the developers left'), c.label)
})

test('a long spec name gives the same notes file in the run and in the review', () => {
  const spec = '/p/specs/' + 'a-very-long-spec-name-that-goes-past-forty-characters-for-sure' + '.md'
  const pick = (kind, args, label) => play(kind, { ...args, specPath: spec }).calls.find(c => label.test(c.label)).prompt.match(/\S+\/\.spec-first\/notes\/(\S+)\.md/)[1]
  const a = pick('run', RUN, /dév essai 1/), b = pick('review', REVIEW, /^Relecteur/)
  assert.equal(a, b)
  assert.ok(a.length <= 40, a)
})

// The watcher, played for real on a temporary folder: 1 s between reads.
const WATCH = `${root}scripts/watch-notes`
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function watch(args, cwd, during) {
  const p = spawn(WATCH, args, { cwd, env: { ...process.env, SPEC_FIRST_NOTES_INTERVAL: '1' } })
  let out = ''
  p.stdout.on('data', d => { out += d })
  const until = async (test, ms = 8000) => { const t0 = Date.now(); while (!test(out) && Date.now() - t0 < ms) await sleep(100); return out }
  try { await during(until) } finally { p.kill('SIGTERM'); await new Promise(r => p.on('close', r)) }
  return out.split('\n').filter(Boolean)
}

test('watch-notes is executable', () => {
  assert.ok(statSync(WATCH).mode & 0o111)
})

test('watch-notes prints each new IMPORTANT: line with its spec, and nothing else', async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'sf-watch-')))
  const notes = join(dir, '.spec-first/notes')
  mkdirSync(notes, { recursive: true })
  const alpha = join(notes, 'alpha.md')
  writeFileSync(alpha, 'NOTE: [critères 1] an old note\nIMPORTANT: [critères 2] an old alarm, already there at start\n')
  const lines = await watch([dir], tmp, async until => {
    await sleep(1500) // the first read: what is there at start is skipped
    appendFileSync(alpha, 'NOTE: [critères 3] an ordinary note\n')
    appendFileSync(alpha, 'IMPORTANT: [critères 3] the shared schema is wrong\n')
    appendFileSync(alpha, 'Not a note. IMPORTANT: in the middle of a line\n')
    await until(o => o.includes('shared schema'))
    writeFileSync(join(notes, 'beta.md'), 'IMPORTANT: [critères 9] first line of a spec that appeared later\n')
    await until(o => o.includes('appeared later'))
    appendFileSync(alpha, 'IMPORTANT: [critères 4] a second alarm\n')
    await until(o => o.includes('second alarm'))
    await sleep(1200) // nothing is printed twice
  })
  assert.deepEqual(lines, [
    '[alpha] IMPORTANT: [critères 3] the shared schema is wrong',
    '[beta] IMPORTANT: [critères 9] first line of a spec that appeared later',
    '[alpha] IMPORTANT: [critères 4] a second alarm',
  ])
  rmSync(dir, { recursive: true, force: true })
})

test('watch-notes without arguments watches the directory it is started from, and waits for the folder to appear', async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'sf-watch-')))
  const lines = await watch([], dir, async until => {
    await sleep(1500)
    mkdirSync(join(dir, '.spec-first/notes'), { recursive: true })
    writeFileSync(join(dir, '.spec-first/notes/gamma.md'), 'IMPORTANT: [critères 1] noted before the folder existed\n')
    await until(o => o.includes('before the folder'))
  })
  assert.deepEqual(lines, ['[gamma] IMPORTANT: [critères 1] noted before the folder existed'])
  rmSync(dir, { recursive: true, force: true })
})

test('a file rewritten shorter is not replayed', async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'sf-watch-')))
  const notes = join(dir, '.spec-first/notes')
  mkdirSync(notes, { recursive: true })
  const f = join(notes, 'delta.md')
  writeFileSync(f, 'IMPORTANT: one\nIMPORTANT: two\nIMPORTANT: three\n')
  const lines = await watch([dir], tmp, async until => {
    await sleep(1500)
    writeFileSync(f, 'IMPORTANT: one\n')
    await sleep(1500)
    appendFileSync(f, 'IMPORTANT: four\n')
    await until(o => o.includes('four'))
  })
  assert.deepEqual(lines, ['[delta] IMPORTANT: four'])
  rmSync(dir, { recursive: true, force: true })
})

// The plugin's monitor: a strict object — an unknown key and the plugin does not load.
test('the plugin declares one monitor that runs the watcher when the skill starts', () => {
  const monitors = JSON.parse(readFileSync(`${root}monitors/monitors.json`, 'utf8'))
  assert.equal(monitors.length, 1)
  const [m] = monitors
  for (const k of Object.keys(m)) assert.ok(['name', 'command', 'description', 'when'].includes(k), k)
  assert.equal(m.when, 'on-skill-invoke:spec-first')
  assert.equal(m.command, '"${CLAUDE_PLUGIN_ROOT}"/scripts/watch-notes')
  assert.ok(m.name && m.description)
})

test('the skill tells the orchestrator what to do with the notes', () => {
  const skill = readFileSync(`${root}skills/spec-first/SKILL.md`, 'utf8')
  assert.match(skill, /^name: spec-first$/m)
  for (const s of ['.spec-first/notes/<specId>.md', 'a line starting with `IMPORTANT:`', 'never a question to him', 'once per note at most', 'each time a run returns: read the whole file', '« noté pendant le run : … »'])
    assert.ok(skill.includes(s), s)
  assert.ok(skill.includes("read the workflow's journal and the new lines of the spec's shared notes"))
  assert.ok(skill.includes('its shared notes (`.spec-first/notes/<specId>.md`'))
})

test('the plugin version is 1.16.0', () => {
  assert.equal(JSON.parse(readFileSync(`${root}.claude-plugin/plugin.json`, 'utf8')).version, '1.16.0')
})
