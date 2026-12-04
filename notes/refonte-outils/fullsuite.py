
import json,glob,os,datetime,re,collections
S='/Users/brownie/.claude/projects/-Users-brownie-GitHub-pyplet/8d6e270c-74a5-4068-9620-9d35dde53273'
def pts(s): return datetime.datetime.fromisoformat(s.replace('Z','+00:00')).astimezone()
R2=re.compile(r'(?:(\d+) failed, )?(\d+) passed[^\n=]{0,120}? in ([\d.]+)s')
def cat(l):
    if l.startswith('Fusion'): return 'fusion'
    if 'dév' in l: return 'dev'
    if 'critique' in l: return 'critic'
    if l.startswith('Relecteur'): return 'reviewer'
    if l.startswith('Testeur'): return 'panel-tester'
    if l.startswith('Réparation'): return 'repair'
    if l.startswith('Après'): return 'after-repair'
    if l.startswith('Pistes'): return 'leads'
    return 'other'
tot=collections.defaultdict(lambda:[0,0.0]); seenwf=collections.defaultdict(set); lst=[]
for wd in sorted(glob.glob(S+'/subagents/workflows/wf_*')):
    wf=os.path.basename(wd)[:11]
    labels={}
    for line in open(wd+'/journal.jsonl'):
        try: j=json.loads(line)
        except: continue
        if j.get('type')=='started': labels[j.get('agentId')]=j.get('label')
    items=[]
    for p in glob.glob(wd+'/agent-*.jsonl'):
        aid=os.path.basename(p)[6:-6]; lab=labels.get(aid,'?')
        for line in open(p):
            try: j=json.loads(line)
            except: continue
            if j.get('type')!='user': continue
            c=(j.get('message') or {}).get('content')
            if not isinstance(c,list): continue
            for x in c:
                if isinstance(x,dict) and x.get('type')=='tool_result':
                    rc=x.get('content')
                    if isinstance(rc,list): rc=' '.join(y.get('text','') for y in rc if isinstance(y,dict))
                    for m in R2.finditer(str(rc)):
                        n=int(m.group(2))+int(m.group(1) or 0); s=float(m.group(3))
                        if n>=140 and s>=60: items.append((pts(j['timestamp']),lab,n,s))
    items.sort()
    for t,lab,n,s in items:
        k=(n,round(s))
        if k in seenwf[wf]: continue
        seenwf[wf].add(k)
        c=cat(lab); tot[(wf,c)][0]+=1; tot[(wf,c)][1]+=s/60
        lst.append((wf,t.strftime('%d %H:%M'),lab[:40],n,round(s/60,1)))
for k,v in sorted(tot.items()): print(k, v[0],'runs', round(v[1],1),'min')
allc=collections.defaultdict(lambda:[0,0.0])
for (wf,c),v in tot.items(): allc[c][0]+=v[0]; allc[c][1]+=v[1]
print('ALL', {c:(v[0],round(v[1])) for c,v in allc.items()}, 'total', sum(v[0] for v in allc.values()), round(sum(v[1] for v in allc.values())))
for x in lst:
    if x[0] in ('wf_df0baa54',): print(x)
