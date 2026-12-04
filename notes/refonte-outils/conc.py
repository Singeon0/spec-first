
import json,glob,os,datetime,re,collections
S='/Users/brownie/.claude/projects/-Users-brownie-GitHub-pyplet/8d6e270c-74a5-4068-9620-9d35dde53273'
def pts(s): return datetime.datetime.fromisoformat(s.replace('Z','+00:00')).astimezone()
A=json.load(open('/private/tmp/claude-501/-Users-brownie-GitHub-spec-first/1e4e127c-86db-4722-b1d3-4ba44643cafb/scratchpad/studio/agents.json'))
# concurrency run3
for wf in ['wf_fd157688','wf_57f956a0','wf_1d3af035']:
    ev=[]
    for r in A:
        if not r[0].startswith(wf): continue
        kind='fus' if r[4].startswith('Fusion') else ('dev' if 'dév' in r[4] else ('crit' if 'critique' in r[4] else 'other'))
        ev.append((pts(r[1]).timestamp(),pts(r[2]).timestamp(),kind))
    t0=min(e[0] for e in ev); t1=max(e[1] for e in ev)
    prof=collections.Counter(); 
    step=30
    t=t0
    while t<t1:
        nd=sum(1 for e in ev if e[0]<=t<e[1] and e[2]=='dev'); nf=sum(1 for e in ev if e[0]<=t<e[1] and e[2]=='fus')
        prof[(nd,nf)]+=step; t+=step
    tot=sum(prof.values())
    devavg=sum(k[0]*v for k,v in prof.items())/tot
    print(wf,'span %.0f min'%(tot/60),'avg dev agents %.2f'%devavg, 'time with 0 dev & fusion running %.0f min'%(sum(v for k,v in prof.items() if k[0]==0 and k[1]>0)/60),
      'dev-count minutes', {n: round(sum(v for k,v in prof.items() if k[0]==n)/60) for n in range(0,7)})
# REPL limit errors and suites
lim=collections.Counter(); lims=[]
for wd in glob.glob(S+'/subagents/workflows/wf_*'):
    labels={}
    for line in open(wd+'/journal.jsonl'):
        try: j=json.loads(line)
        except: continue
        if j.get('type')=='started': labels[j.get('agentId')]=j.get('label')
    for p in glob.glob(wd+'/agent-*.jsonl'):
        aid=os.path.basename(p)[6:-6]
        for line in open(p):
            if 'exceeded its wall-clock limit' in line:
                j=json.loads(line)
                if j.get('type')=='user':
                    lims.append((os.path.basename(wd)[:11], labels.get(aid), pts(j['timestamp']).strftime('%d %H:%M')))
for x in sorted(set(lims)): print('LIMIT',x)
