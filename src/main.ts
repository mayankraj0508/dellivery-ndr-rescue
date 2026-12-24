import 'dotenv/config'
import {spawn} from 'node:child_process'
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
  if(env.LLM_API_KEY&&!env.GEMINI_MODEL)await verifyFlash().catch(()=>console.warn('Flash discovery failed. Using fallback.'))
  let db:MongoClient
  try{
    db=await new MongoClient(env.MONGODB_URI!,{serverSelectionTimeoutMS:10000}).connect()
    console.log('Atlas connected')
  }catch(e:any){
    if(!env.RENDER||env.ENABLE_EVAL_HOOKS!=='true')throw e
    console.warn('Atlas unavailable',e.constructor.name,e.cause?.code||'unknown')
    try{
      const ip=await (await fetch('https://api.ipify.org',{signal:AbortSignal.timeout(4000)})).text()
      if(/^\d{1,3}(\.\d{1,3}){3}$/.test(ip))console.log('Render outbound IP',ip)
    }catch{}
    phase='temporary MongoDB'
    const {MongoMemoryServer}=await import('mongodb-memory-server')
    const local=await MongoMemoryServer.create({instance:{ip:'127.0.0.1',args:['--wiredTigerCacheSizeGB','0.25']}})
    db=await new MongoClient(local.getUri('sandbox')).connect()
    env.EPHEMERAL='true'
    console.warn('Temporary sandbox MongoDB active. Data will expire at restart.')
  }
  phase="TMS tenant"
  const service=new Service(db.db().collection<Chat>('conversations'),env.APP_SECRET!)
  env.TMS_API_KEY ||= await service.tenant()
  if(env.RENDER){
    const names=['TMS_API_KEY','MONGODB_URI','APP_SECRET','LLM_API_KEY','ENABLE_EVAL_HOOKS','OPS_TOKEN','WEBHOOK_TOKEN','RENDER_API_KEY']
    writeFileSync('.env',names.map(k=>k+'='+JSON.stringify(env[k]||'')).join('\n'),{mode:0o600})
  }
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
