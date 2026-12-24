import 'dotenv/config'
import {MongoClient} from 'mongodb'
import {Service} from './service.ts'
import {appFor} from './http.ts'
import {Tms} from './tms.ts'
import type {Chat} from './agent.ts'
import {setTimeout as pause} from 'node:timers/promises'

async function boot(){
  const env=process.env
  for(const k of ['MONGODB_URI','TMS_API_KEY','OPS_TOKEN','APP_SECRET','WEBHOOK_TOKEN']){
    if(!env[k])throw Error('incomplete config')
  }
  const db=await new MongoClient(env.MONGODB_URI!,{serverSelectionTimeoutMS:12000}).connect()
  const service=new Service(db.db().collection<Chat>('conversations'),env.APP_SECRET!)
  await service.init()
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
boot().catch(()=>{console.error('Startup failed. Check configuration and database access.');process.exit(1)})
