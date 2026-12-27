import 'dotenv/config'
import {spawn} from 'node:child_process'
import {usage} from './nlu.ts'
import {verifyFlash} from './model.ts'
import {MongoClient} from 'mongodb'
import {Service} from './service.ts'
import {appFor} from './http.ts'
import {Tms} from './tms.ts'
import type {Chat} from './agent.ts'
import {setTimeout as pause} from 'node:timers/promises'

let phase='configuration'
async function boot(){
  const env=process.env
  for(const k of ['MONGODB_URI','OPS_TOKEN','APP_SECRET','WEBHOOK_TOKEN']){
    if(!env[k])throw Error('incomplete config')
  }
  phase="Atlas connection"
  if(env.LLM_API_KEY&&!env.GEMINI_MODEL)await verifyFlash().catch(()=>console.warn('Flash discovery failed. Using fallback.'))
  // A missing store must never look like an empty desk or clear opt-outs.
  const db=await new MongoClient(env.MONGODB_URI!).connect()
  await db.db().command({ping:1})
  console.log('Configured MongoDB connected')
  phase="TMS tenant"
  const service=new Service(db.db().collection<Chat>('conversations'),env.APP_SECRET!)
  env.TMS_API_KEY ||= await service.tenant()
  phase="Mongo indexes and recovery"
  await service.init()

  appFor(service,env).listen(Number(env.PORT||3000),'0.0.0.0')
  // One invocation across all Render workers and restarts. The unique Mongo
  // key is inserted before any inference and the aggregate is retained.
  if(env.RENDER&&env.LLM_API_KEY){
    const runHeld=async()=>{
      const runs=db.db().collection<{_id:string,started:Date,score?:unknown}>('evaluation_runs')
      const id={_id:'held-adc79d34bba7d206a10157d29b4d603987f8fe28e69639705bd37cb5224be17b'}
      const claimed=await runs.updateOne(id,{$setOnInsert:{started:new Date()}},{upsert:true})
      if(!claimed.upsertedCount)return
      const {replay}=await import('../scripts/model-simulator.ts')
      const score=await replay('held')
      await runs.updateOne(id,{$set:{score}})
    }
    void runHeld().catch(()=>console.warn('Dialogue run failed'))
  }
  // Aggregate counters only. No prompts, identifiers or model output in logs.
  if(env.RENDER){
    let previous=0
    setInterval(()=>{
      if(usage.eligible!==previous)console.log('Dialogue live counters',JSON.stringify(usage))
      previous=usage.eligible
    },30000).unref()
  }
  if(env.RUN_MODEL_REPLAY==='true'&&env.GEMINI_MODEL){
    const task=spawn(process.execPath,['--import','tsx','scripts/eval.ts','--model','--download'],{
      env:{PATH:env.PATH,LLM_API_KEY:env.LLM_API_KEY,GEMINI_MODEL:env.GEMINI_MODEL,DOTENV_CONFIG_PATH:'/dev/null'},
      stdio:['ignore','inherit','ignore'],timeout:240000
    })
    task.on('exit',code=>console.log('Model replay exit',code))
  }
  const key=env.TMS_API_KEY!
  if(env.RENDER_EXTERNAL_URL){
    const url=env.RENDER_EXTERNAL_URL+'/api/events/'+env.WEBHOOK_TOKEN
    const registry=db.db().collection('registry')
    const id=service.id(key+url)
    if(!await registry.findOne({id})){
      new Tms(key).request('webhooks',{url},id).then(()=>registry.insertOne({id})).catch(()=>console.warn('Webhook registration failed'))
    }
  }
  setInterval(()=>service.reminders().catch(()=>console.warn('Reminder scan failed')),60000)
  for(;;){
    try{await service.sync(key)}catch{console.warn('Sync interrupted')}
    await pause(180000)
  }
}
boot().catch(error=>{
  const reason=String(error?.message)
  const kind=['authentication failed','ECONNREFUSED','ETIMEDOUT','ENOTFOUND','TLS','allowlist','timed out','bad auth','TMS 503'].find(v=>reason.toLowerCase().includes(v.toLowerCase()))
  console.error('Startup failed',phase,error?.constructor?.name,kind||'unspecified')
  process.exit(1)
})
