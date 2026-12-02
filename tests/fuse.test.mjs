// The fusion command (scripts/fuse): the mechanical part of a fusion in one call. Played on a throwaway
// git repository with real worktrees: a clean merge writes its trailers and removes the copy, local config is
// never merged, a merge already done is recognised, a conflict is left open for the agent, nothing is lost.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, copyFileSync, existsSync, chmodSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SRC = new URL('../scripts/fuse', import.meta.url).pathname
const sh = (cwd, cmd) => execFileSync('bash', ['-c', cmd], { cwd, encoding: 'utf8' })
const RUN = 'Spec-First-Run: abc123'
function project() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'sf-fuse-')))
  sh(root, 'git init -q -b main . && git config user.email t@example.invalid && git config user.name t && echo /.spec-first/ >> .git/info/exclude && echo one > a.txt && echo keep > .env.example && git add -A && git commit -qm one')
  mkdirSync(join(root, '.spec-first/bin'), { recursive: true })
  const bin = join(root, '.spec-first/bin/fuse')
  copyFileSync(SRC, bin); chmodSync(bin, 0o755)
  const base = sh(root, 'git rev-parse HEAD').trim()
  const copies = join(root, '.spec-first/copies')
  const add = (name, branch) => { const wt = join(copies, name, 'wt'); mkdirSync(join(copies, name), { recursive: true }); sh(root, 'git worktree add -q "' + wt + '" -b ' + branch + ' ' + base); return wt }
  const into = add('integ', 'integ')
  const group = n => ({ wt: add('g' + n, 'g' + n), br: 'g' + n, n: String(n) })
  const fuse = (g, ids, extra = []) => spawnSync(bin, ['merge', '--into', into, '--copy', g.wt, '--branch', g.br, '--group', g.n, '--base', base, '--criteria', ids, '--validated', ids, '--run', RUN, ...extra], { encoding: 'utf8' })
  const remove = g => spawnSync(bin, ['remove', '--copy', g.wt, '--branch', g.br], { encoding: 'utf8' })
  return { root, into, base, group, fuse, remove, bin }
}

test('a clean merge: one call, trailers written, local files dropped, copy and branch removed', () => {
  const p = project()
  const g = p.group(1)
  sh(g.wt, 'echo two > b.txt && git add b.txt && git commit -qm dev && echo three > c.txt && echo SECRET=1 > .env && mkdir -p pkg/__pycache__ && echo x > pkg/__pycache__/m.pyc && echo y > pkg/m.py')
  const r = p.fuse(g, '3, 4')
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /^MERGED group 1\n/)
  assert.match(r.stdout, /\ndropped: \.env\n/)
  assert.match(r.stdout, /removed: yes/)
  const msg = sh(p.into, 'git log -1 --format=%B')
  assert.match(msg, /^spec-first : groupe 1\n\nSpec-First-Validated: 3, 4\nSpec-First-Run: abc123\n/)
  assert.equal(sh(p.into, 'git log -1 --format=%P').trim().split(' ').length, 2, 'a merge commit')
  assert.equal(sh(p.into, 'git ls-files').trim(), '.env.example\na.txt\nb.txt\nc.txt\npkg/m.py')
  assert.match(sh(p.into, 'git log --format=%B -3'), /Spec-First-Criterion: 3\nSpec-First-Criterion: 4/)
  assert.equal(existsSync(g.wt), false)
  assert.equal(sh(p.root, 'git branch --list g1').trim(), '')
  assert.equal(sh(p.root, 'git status --porcelain').trim(), '', 'the project itself is untouched')
})

test('a file the developer committed although it is local config is dropped; a tracked one is kept', () => {
  const p = project()
  const g = p.group(1)
  sh(g.wt, 'echo S=1 > .env.local && echo changed > .env.example && git add -A && git commit -qm dev')
  const r = p.fuse(g, '1')
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.equal(sh(p.into, 'git ls-files').trim(), '.env.example\na.txt')
  assert.equal(sh(p.into, 'cat .env.example').trim(), 'changed')
})

test('the files both sides changed are listed for the tests, and a dependency file that came in', () => {
  const p = project()
  const g1 = p.group(1), g2 = p.group(2)
  sh(g1.wt, 'printf "one\\nfrom g1\\n" > a.txt && echo x > only1.txt')
  sh(g2.wt, 'printf "zero\\none\\n" > a.txt && echo "dep" > requirements.txt')
  assert.match(p.fuse(g1, '1').stdout, /^MERGED group 1\nboth: ?\n/)
  const r = p.fuse(g2, '2')
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(r.stdout, /\nboth: a\.txt ?\n/)
  assert.match(r.stdout, /\nmanifests: requirements\.txt ?\n/)
  assert.equal(sh(p.into, 'cat a.txt'), 'zero\none\nfrom g1\n')
})

test('already merged: recognised by its trailers, nothing merged twice; branch gone without trailer: GONE', () => {
  const p = project()
  const g = p.group(1)
  sh(g.wt, 'echo two > b.txt')
  assert.equal(p.fuse(g, '1').status, 0)
  const head = sh(p.into, 'git rev-parse HEAD')
  const again = p.fuse(g, '1')
  assert.equal(again.status, 0)
  assert.match(again.stdout, /^ALREADY group 1 \(its branch is gone/)
  assert.equal(sh(p.into, 'git rev-parse HEAD'), head)
  const ghost = p.fuse({ wt: p.root + '/nowhere', br: 'g9', n: '9' }, '9')
  assert.equal(ghost.status, 11)
  assert.match(ghost.stdout, /^GONE group 9/)
})

test('nothing to merge: an empty commit still carries the trailers', () => {
  const p = project()
  const g = p.group(1)
  const r = p.fuse(g, '7')
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.match(sh(p.into, 'git log -1 --format=%B'), /Spec-First-Validated: 7\nSpec-First-Run: abc123/)
})

test('a conflict is left open for the agent: nothing lost, the copy kept until « remove »', () => {
  const p = project()
  const g1 = p.group(1), g2 = p.group(2)
  sh(g1.wt, 'echo from-g1 > a.txt')
  sh(g2.wt, 'echo from-g2 > a.txt')
  assert.equal(p.fuse(g1, '1').status, 0)
  const r = p.fuse(g2, '2')
  assert.equal(r.status, 10, r.stdout + r.stderr)
  assert.match(r.stdout, /^CONFLICT group 2[^\n]*\nconflicts: a\.txt/)
  assert.ok(existsSync(g2.wt), 'the copy is still there')
  // A second call while the merge is open is refused, never a reset.
  const blocked = p.fuse(g2, '2')
  assert.equal(blocked.status, 3)
  assert.match(blocked.stdout, /^REFUSED a merge is already open/)
  // The agent resolves and commits: the message keeps its trailers.
  sh(p.into, 'echo both > a.txt && git add a.txt && git commit -q --no-edit --cleanup=strip')
  assert.match(sh(p.into, 'git log -1 --format=%B'), /Spec-First-Validated: 2\nSpec-First-Run: abc123/)
  const rm = p.remove(g2)
  assert.match(rm.stdout, /removed: yes/)
  assert.equal(existsSync(g2.wt), false)
})

test('refused: uncommitted changes in the integration copy; remove never touches the project or a foreign folder', () => {
  const p = project()
  const g = p.group(1)
  sh(g.wt, 'echo two > b.txt')
  sh(p.into, 'echo dirty >> a.txt')
  const r = p.fuse(g, '1')
  assert.equal(r.status, 3)
  assert.match(r.stdout, /^REFUSED uncommitted changes/)
  const other = realpathSync(mkdtempSync(join(tmpdir(), 'sf-other-')))
  for (const dir of [p.root, other]) {
    const out = spawnSync(p.bin, ['remove', '--copy', dir], { encoding: 'utf8' }).stdout
    assert.match(out, /removed: no/)
    assert.ok(existsSync(dir))
  }
})
