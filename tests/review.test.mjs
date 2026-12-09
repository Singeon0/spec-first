import fs from 'node:fs'
const src = fs.readFileSync(new URL('../workflows/review.js', import.meta.url), 'utf8').replace('export const meta', 'const meta')
const AF = Object.getPrototypeOf(async function(){}).constructor
const run = (args, agent) => new AF('args', 'agent', 'log', src)(args, agent, m => console.log('LOG', m))
const base = { specPath: '/p/specs/x.md', projectRoot: '/p', baseCommit: 'abc1234', criteria: [{id:'1',text:'a'},{id:'2',text:'b'}] }
console.log(JSON.stringify(await run({ ...base }, async () => null)))
console.log(JSON.stringify(await run({ ...base, panel: [{name:'t', brief:'x', criteria:['9']}] }, async () => null)))
let prompts = []
const r = await run({ ...base, panel: [
  {name:'testeur', brief:'drive UI', criteria:['1','2'], effort:'xhigh'},
  {name:'sécurité', brief:'look for holes'},
  {name:'muet', brief:'x'} ] }, async (p, o) => {
    prompts.push(o.label)
    if (o.label.startsWith('muet')) return null
    if (o.label.startsWith('testeur')) return { verdicts: [{id:'1',verdict:'pass',proof:'ok'},{id:'2',verdict:'pass',proof:'ok'}], findings: [{criterion:'2',severity:'major',proven:true,title:'Crash à l\'export',proof:'cmd'}] }
    return { verdicts: [], findings: [{criterion:'2',severity:'major',proven:true,title:'crash à l’export',proof:'x'},{criterion:'general',severity:'minor',proven:false,title:'style',proof:'-'}], environmentProblems:['token absent'] }
})
console.log(prompts, JSON.stringify(r, null, 1))
