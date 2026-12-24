/** Crash after the sandbox accepts a write but before the application can save success.
 * Uses a dedicated local database and a disposable tenant. No model calls or raw data logs.
 */
import {spawnSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {MongoClient} from 'mongodb'
import type {Chat} from '../src/agent.ts'
import {dates} from '../src/understand.ts'
import {Service} from '../src/service.ts'
import {Tms,ndr} from '../src/tms.ts'

async function run(){
  const dbName=process.env.RESTART_TEST_DB || 'restart_'+randomUUID()
  const secret=process.env.RESTART_TEST_SECRET || randomUUID()
  const db=await new MongoClient('mongodb://127.0.0.1:27017',{serverSelectionTimeoutMS:4000}).connect()
  const collection=db.db(dbName).collection<Chat>('chats')
  const child=process.argv.includes('--child')
  try{
    if(child){
      const chat=await collection.findOne({})
      if(!chat)throw Error()
      const service=new Service(collection,secret,key=>new Tms(key,async(url,opts)=>{
        const response=await fetch(url,opts)
        if(response.ok && String(url).endsWith('/reattempt')){
          await response.arrayBuffer()
          process.exit(86)
        }
        return response
      }))
      await service.turn(chat._id,'yes')
      throw Error()
    }
    const tenant=await new Tms('').request('sandbox/tenants',{})
    if(!tenant.api_key)throw Error()
    const tms=new Tms(tenant.api_key)
    const n=ndr.parse(await tms.request('sandbox/ndr',{
      reason_code:'FUTURE_DELIVERY_REQUESTED',customer_name:'Test',language:'en'
    },randomUUID()))
    const initial=new Service(collection,secret)
    await initial.init()
    const chat=await initial.ingest(n,tenant.api_key)
    const date=dates()[1]
    await initial.turn(chat._id,date+' afternoon')
    const childResult=spawnSync(process.execPath,['--import','tsx','scripts/restart.ts','--child'],{
      env:{...process.env,LLM_API_KEY:'',RESTART_TEST_DB:dbName,RESTART_TEST_SECRET:secret},
      stdio:'ignore',timeout:90000
    })
    if(childResult.status!==86||!await collection.countDocuments({state:'writing'}))throw Error()
    let replayPosts=0
    const recovered=new Service(collection,secret,key=>new Tms(key,async(url,opts)=>{
      if(opts?.method==='POST')replayPosts++
      return fetch(url,opts)
    }))
    await recovered.init()
    await recovered.turn(chat._id,'yes')
    const shipment=await tms.request('shipments/'+n.awb)
    if(replayPosts || !await collection.countDocuments({state:'resolved'}) ||
      shipment.next_attempt?.date!==date || shipment.next_attempt?.slot!=='afternoon' ||
      shipment.timeline.filter((e:any)=>e.event==='REATTEMPT_SCHEDULED').length!==1)throw Error()
    console.log('PASS • confirmed via timeline, zero replay POSTs and one booking')
  }finally{
    if(!child&&!process.env.RESTART_TEST_DB)await db.db(dbName).dropDatabase()
    await db.close()
  }
}
run().catch(()=>{console.error('Restart check failed');process.exitCode=1})
