import {setTimeout as wait} from 'node:timers/promises'
import {Gemini,type Query,type Understanding} from '../src/nlu.ts'
import {simulate} from './simulator.ts'

// Batch independent synthetic turns only. A row is queued by receive() and
// its next turn waits for that row's result. No gold labels go to Gemini.
export async function replay(split:'dev'|'held'){
  if(!process.env.LLM_API_KEY)throw Error('Model key required')
  const model=new Gemini()
  const size=16
  let next=0,active=false
  const queue:{query:Query,done:(value?:Understanding)=>void}[]=[]
  async function drain(){
    if(active)return
    active=true
    while(queue.length){
      await wait(Math.max(15,next-Date.now()))
      const chunk=queue.splice(0,size)
      const start=Date.now()
      const results=await model.classify(chunk.map(r=>r.query),30000)
      next=start+Math.ceil(60000/Math.min(Number(process.env.GEMINI_RPM||12),10))+100
      if(model.stats.requests<=2||model.stats.requests%5===0)console.log('Dialogue progress',split,JSON.stringify(model.stats))
      chunk.forEach((r,i)=>r.done(results[i]))
    }
    active=false
  }
  const score=await simulate(split,(words,context)=>new Promise(resolve=>{
    queue.push({query:{words,context:typeof context==='object'?context:undefined},done:resolve})
    void drain()
  }),size*2)
  console.log('Dialogue usage',split,JSON.stringify(model.stats))
  return score
}
if(process.argv[1]?.endsWith('/model-simulator.ts'))await replay(process.argv.includes('--held')?'held':'dev')
