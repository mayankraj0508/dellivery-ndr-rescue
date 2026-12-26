import 'dotenv/config'
import {spawn} from 'node:child_process'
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
  if(env.RUN_MODEL_REPLAY==='true'&&env.GEMINI_MODEL){
    const task=spawn(process.execPath,['--import','tsx','scripts/eval.ts','--model','--download'],{
      env:{PATH:env.PATH,LLM_API_KEY:env.LLM_API_KEY,GEMINI_MODEL:env.GEMINI_MODEL,DOTENV_CONFIG_PATH:'/dev/null'},
      stdio:['ignore','inherit','ignore'],timeout:240000
    })
    task.on('exit',code=>console.log('Model replay exit',code))
  }
  const key=env.TMS_API_KEY!
  if(env.RENDER){
    const audit=async()=>{
      const api=new Tms(key)
      for await(const c of service.db.find({eval:false,$or:[{muted:true},{state:'human',action:'address',plan:{$exists:true}}]})){
        const row=await api.request('shipments/'+encodeURIComponent(c.n.awb))
        console.log('Review check',JSON.stringify({action:c.action,optedOut:row.opted_out===true,
          ndr:row.status==='NDR',events:row.timeline.map((e:any)=>String(e.event).match(/^[A-Z_]{1,50}$/)?.[0]),
          matchesCity:row.address?.city===c.draft.city,matchesPin:row.address?.pincode===c.draft.pincode}))
      }
    }
    audit().catch(()=>console.warn('Review check unavailable'))
  }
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
