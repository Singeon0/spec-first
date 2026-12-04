
import json,glob,os,datetime,re,sys,collections
S='/Users/brownie/.claude/projects/-Users-brownie-GitHub-pyplet/8d6e270c-74a5-4068-9620-9d35dde53273'
def pts(s): return datetime.datetime.fromisoformat(s.replace('Z','+00:00')).astimezone()
rows=[]
for wd in sorted(glob.glob(S+'/subagents/workflows/wf_*')):
    wf=os.path.basename(wd)
    labels={}; phases={}
    jp=wd+'/journal.jsonl'
    if os.path.exists(jp):
        for line in open(jp):
            try: j=json.loads(line)
            except: continue
            if j.get('type')=='started': labels[j.get('agentId')]=j.get('label'); phases[j.get('agentId')]=j.get('phase')
    for p in glob.glob(wd+'/agent-*.jsonl'):
        aid=os.path.basename(p)[6:-6]
        first=last=None; models=collections.Counter(); turns=0; calls=0; tw=0.0; uses={}; synth=0; outtok=0
        for line in open(p):
            try: j=json.loads(line)
            except: continue
            t=j.get('timestamp')
            if not t: continue
            t=pts(t); first=first or t; last=t
            m=j.get('message') or {}; c=m.get('content')
            if j.get('type')=='assistant':
                if m.get('model'): models[m['model']]+=1
                if m.get('model')=='<synthetic>' and isinstance(c,list) and any(isinstance(x,dict) and x.get('type')=='text' for x in c): synth+=1
                u=m.get('usage') or {}; outtok+=u.get('output_tokens',0) or 0
                turns+=1
                if isinstance(c,list):
                    for x in c:
                        if isinstance(x,dict) and x.get('type')=='tool_use': calls+=1; uses[x['id']]=t
            elif j.get('type')=='user' and isinstance(c,list):
                for x in c:
                    if isinstance(x,dict) and x.get('type')=='tool_result' and x.get('tool_use_id') in uses:
                        tw+=(t-uses.pop(x['tool_use_id'])).total_seconds()
        if not first: continue
        mm=','.join(k for k,_ in models.most_common(2) if k!='<synthetic>')
        rows.append((wf,first,last,(last-first).total_seconds()/60,labels.get(aid,'?'),mm,turns,calls,tw/60,synth,outtok,aid))
rows.sort(key=lambda r:(r[0],r[1]))
json.dump([[r[0],r[1].isoformat(),r[2].isoformat(),r[3],r[4],r[5],r[6],r[7],r[8],r[9],r[10],r[11]] for r in rows],open('/private/tmp/claude-501/-Users-brownie-GitHub-spec-first/1e4e127c-86db-4722-b1d3-4ba44643cafb/scratchpad/studio/agents.json','w'))
for r in rows:
    print('%s %s→%s %6.1fm %-45s %-28s t%-3d c%-3d tool%6.1fm syn%d out%d %s'%(r[0][:11],r[1].strftime('%d %H:%M'),r[2].strftime('%H:%M'),r[3],(r[4] or '?')[:45],r[5][:28],r[6],r[7],r[8],r[9],r[10],r[11][:8]))
