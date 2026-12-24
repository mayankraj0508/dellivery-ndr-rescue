import 'dotenv/config'
import {randomBytes} from 'node:crypto'
import {appendFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {MongoClient} from 'mongodb'
import {Tms} from '../src/tms.ts'
import {verifyFlash} from '../src/model.ts'

const env=process.env
const name='dellivery-ndr-rescue'
async function render(path:string,body?:object){
  const r=await fetch('https://api.render.com/v1/'+path,{
    method:body?'POST':'GET',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.RENDER_API_KEY},
    body:JSON.stringify(body),signal:AbortSignal.timeout(30000)
  })
  if(!r.ok)throw Error('Render HTTP '+r.status)
  return await r.json() as any
}
let phase='config'
async function deploy(){
  if(['LLM_API_KEY','RENDER_API_KEY','MONGODB_URI'].some(k=>!env[k]))throw Error()
  phase='Atlas ping'
  const mongo=new MongoClient(env.MONGODB_URI!,{serverSelectionTimeoutMS:10000})
  try{await mongo.connect();await mongo.db().command({ping:1})}finally{await mongo.close()}
  phase='Gemini Flash test'
  const model=await verifyFlash()
  phase='Render workspace'
  const owners=await render('owners?limit=100')
  const ownerId=env.RENDER_OWNER_ID||(owners.length===1&&owners[0].owner.id)
  if(!ownerId)throw Error()
  phase='existing service check'
  const existing=await render('services?ownerId='+encodeURIComponent(ownerId)+'&name='+name)
  if(existing.some((s:any)=>s.service.name===name)){console.log('Service already exists. Skipped creation.');return}
  phase='sandbox tenant'
  const generated:Record<string,string>={}
  for(const k of ['APP_SECRET','WEBHOOK_TOKEN','OPS_TOKEN'])if(!env[k])generated[k]=randomBytes(32).toString('hex')
  if(!env.TMS_API_KEY)generated.TMS_API_KEY=(await new Tms('').request('sandbox/tenants',{})).api_key
  if(!env.TMS_API_KEY&&!generated.TMS_API_KEY)throw Error()
  if(Object.keys(generated).length)appendFileSync('.env','\n'+Object.entries(generated).map(([k,v])=>k+'='+v).join('\n')+'\n',{mode:0o600})
  const values={...env,...generated,ENABLE_EVAL_HOOKS:'true',GEMINI_MODEL:model} as Record<string,string>
  const envVars=['GEMINI_MODEL','LLM_API_KEY','TMS_API_KEY','MONGODB_URI','APP_SECRET','WEBHOOK_TOKEN','OPS_TOKEN','ENABLE_EVAL_HOOKS','RENDER_API_KEY'].map(key=>({key,value:values[key]}))
  phase='Render create'
  const created=await render('services',{type:'web_service',name,ownerId,repo:'https://github.com/mayankraj0508/'+name,
    branch:'main',autoDeploy:'yes',envVars,serviceDetails:{runtime:'node',region:'singapore',plan:'free',healthCheckPath:'/healthz',
      envSpecificDetails:{buildCommand:'npm install --include=dev && npm run build',startCommand:'npm start'}}})
  const url=created.service.serviceDetails.url
  if(!/^https:\/\/[\w-]+\.onrender\.com$/.test(url))throw Error()
  console.log('Render URL',url)
  mkdirSync('private',{recursive:true})
  writeFileSync('private/url',url,{mode:0o600})
  phase='Render readiness'
  for(let attempt=0;attempt<60;attempt++){
    await new Promise(r=>setTimeout(r,10000))
    try{if((await fetch(url+'/healthz',{signal:AbortSignal.timeout(10000)})).ok){console.log('Health passed');return}}catch{}
  }
  throw Error()
}
deploy().catch(()=>{console.error('Deployment stopped at '+phase);process.exitCode=1})
