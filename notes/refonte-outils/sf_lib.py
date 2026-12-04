
import json, glob, os, sys, datetime, re, collections
S = os.environ['SF_SESSION']  # session path without .jsonl
def pts(s): return datetime.datetime.fromisoformat(s.replace('Z','+00:00')).astimezone()
def analyze(path, top=8, show_text=0):
    uses = {}; rows = []; prev_t = None; model_time = 0.0; tool_time = 0.0
    first = last = None; texts = []
    last_was_result_t = None
    for line in open(path):
        try: j = json.loads(line)
        except Exception: continue
        t = j.get('timestamp')
        if not t: continue
        t = pts(t)
        if first is None: first = t
        last = t
        m = j.get('message') or {}
        c = m.get('content')
        if j.get('type') == 'assistant' and isinstance(c, list):
            if last_was_result_t is not None:
                model_time += (t - last_was_result_t).total_seconds(); last_was_result_t = None
            for x in c:
                if not isinstance(x, dict): continue
                if x.get('type') == 'tool_use':
                    inp = x.get('input') or {}
                    prev = inp.get('code') or inp.get('command') or json.dumps(inp, ensure_ascii=False)
                    uses[x.get('id')] = (t, x.get('name'), prev)
                elif x.get('type') == 'text' and x.get('text','').strip():
                    texts.append((t, x['text']))
        elif j.get('type') == 'user' and isinstance(c, list):
            for x in c:
                if isinstance(x, dict) and x.get('type') == 'tool_result':
                    u = uses.pop(x.get('tool_use_id'), None)
                    if u:
                        d = (t - u[0]).total_seconds()
                        tool_time += d
                        rc = x.get('content')
                        if isinstance(rc, list): rc = ' '.join(y.get('text','') for y in rc if isinstance(y, dict))
                        rows.append((d, u[0], u[1], u[2], str(rc or '')))
            last_was_result_t = t
    total = (last - first).total_seconds() if first else 0
    print('   total %.1f min | tool wall(sum) %.1f min | model(after results) %.1f min | calls %d' % (total/60, tool_time/60, model_time/60, len(rows)))
    byname = collections.defaultdict(lambda: [0, 0.0])
    for d, t, n, p, rc in rows:
        byname[n][0] += 1; byname[n][1] += d
    print('   by tool:', ', '.join('%s x%d %.1fmin' % (k, v[0], v[1]/60) for k, v in sorted(byname.items(), key=lambda kv: -kv[1][1])[:8]))
    for d, t, n, p, rc in sorted(rows, key=lambda r: -r[0])[:top]:
        print('   %6.0fs %s %s :: %s  => %s' % (d, t.strftime('%H:%M:%S'), n, re.sub(r'\s+', ' ', p)[:260], re.sub(r'\s+', ' ', rc)[:160]))
    if show_text:
        for t, x in texts[-show_text:]:
            print('   TEXT %s %s' % (t.strftime('%H:%M:%S'), re.sub(r'\s+', ' ', x)[:500]))
    return rows
def find(wf, pat, after=None):
    sub = S + '/subagents/workflows/' + wf
    labels = {}
    for line in open(sub + '/journal.jsonl'):
        try: j = json.loads(line)
        except Exception: continue
        if j.get('type') == 'started': labels[j.get('agentId')] = j.get('label')
    out = []
    for aid, lab in labels.items():
        if lab and re.search(pat, lab):
            p = sub + '/agent-' + aid + '.jsonl'
            if os.path.exists(p):
                ft = None
                for line in open(p):
                    try:
                        ft = pts(json.loads(line)['timestamp']); break
                    except Exception: continue
                out.append((ft, lab, p))
    out.sort(key=lambda r: r[0] or datetime.datetime.min.replace(tzinfo=datetime.timezone.utc))
    return out
