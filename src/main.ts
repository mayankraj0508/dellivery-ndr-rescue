import 'dotenv/config'
import {writeFileSync} from 'node:fs'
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
  const db=await new MongoClient(env.MONGODB_URI!,{serverSelectionTimeoutMS:12000}).connect()
  phase="TMS tenant"
  const service=new Service(db.db().collection<Chat>('conversations'),env.APP_SECRET!)
  env.TMS_API_KEY ||= await service.tenant()
  if(env.RENDER){
    const names=['TMS_API_KEY','MONGODB_URI','APP_SECRET','LLM_API_KEY','ENABLE_EVAL_HOOKS','OPS_TOKEN','WEBHOOK_TOKEN','RENDER_API_KEY']
    writeFileSync('.env',names.map(k=>k+'='+JSON.stringify(env[k]||'')).join('\n'),{mode:0o600})
  }
  phase="Mongo indexes and recovery"
  await service.init()
  if(env.LLM_API_KEY&&!env.GEMINI_MODEL)verifyFlash().catch(()=>console.warn('Flash discovery failed. Using fallback.'))
  appFor(service,env).listen(Number(env.PORT||3000),'0.0.0.0')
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
