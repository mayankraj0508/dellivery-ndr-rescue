import 'dotenv/config'
import {MongoClient} from 'mongodb'
import {randomUUID} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {appFor} from '../src/http.ts'
import {Service} from '../src/service.ts'
import type {Chat} from '../src/agent.ts'
import {say} from '../src/copy.ts'
import {dates} from '../src/understand.ts'
import {Tms} from '../src/tms.ts'

const reasons=['CUSTOMER_NOT_REACHABLE','ADDRESS_ISSUE','CUSTOMER_REFUSED','COD_NOT_READY','FUTURE_DELIVERY_REQUESTED']
const languages=['en','hinglish','hi','ta'] as const
const when=dates()[1]
const words=[
  [when+' morning','my address is 1 Test Road, near Park, ','I never ordered this','pay online','yes'],
  [when+' subah','mera pata 1 Test Road, near Park, ','mujhe nahi chahiye','online kar do','haan'],
  [when+' सुबह','पता 1 टेस्ट रोड, पार्क के पास, ','नहीं चाहिए','ऑनलाइन भुगतान','हाँ'],
  [when+' காலை','முகவரி 1 சாலை, பூங்கா அருகில், ','வேண்டாம்','ஆன்லைன்','ஆம்']
]
async function main(){
  let base=process.env.LIVE_URL
  let cleanup=async()=>{}
  if(process.argv.includes('--local')){
    const mongo=await new MongoClient('mongodb://127.0.0.1:27017').connect()
    const db=mongo.db('smoke_'+randomUUID())
    const service=new Service(db.collection<Chat>('chats'),randomUUID())
    await service.init()
    const server=appFor(service,{ENABLE_EVAL_HOOKS:'true'}).listen(0)
    base='http://localhost:'+(server.address() as any).port
    cleanup=async()=>{server.close();await db.dropDatabase();await mongo.close()}
  }else if(!base?.startsWith('https://'))throw Error('Set LIVE_URL')
  const post=async(path:string,body:object)=>{
    const r=await fetch(base+'/api/eval/conversations'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(95000)})
    if(!r.ok)throw Error('Hook HTTP '+r.status)
    const data:any=await r.json()
    if(!data.messages?.[0]?.text)throw Error('No reply')
    return data
  }
  let passed=0
  try{
    const {api_key}=await new Tms('').request('sandbox/tenants',{})
    if(!api_key)throw Error('Tenant failed')
    const tms=new Tms(api_key)
    // One tenant. Space groups to stay within the joint caller + app budget.
    for(let i=0;i<languages.length;i++){
      const start=Date.now()
      const language=languages[i]
      for(const [j,reason_code] of reasons.entries()){
        let step='seed'
        try{
          const e=await tms.request('sandbox/ndr',{reason_code,language,customer_name:'Test'},randomUUID())
          const awb=e.awb
          let pin='',city='',lookupCity=''
          if(j===1){
            // Pick a different destination in this tenant, independently of the original NDR.
            const feed=await tms.request('ndr?status=open&page=1&per_page=50')
            for(const {address} of feed.data){
              if(address.city===e.address.city)continue
              const info=await tms.lookupPin(address.pincode)
              if(!info.serviceable||info.city===e.address.city)continue
              pin=address.pincode;lookupCity=info.city||'';city=lookupCity||address.city;break
            }
            if(!pin||!city)throw Error('No alternate serviceable destination')
          }
          step='open'
          const {conversation_id}=await post('',{awb,tms_api_key:api_key})
          const url='/'+conversation_id+'/messages'
          step='proposal'
          if(j===1){
            const send=async(text:string)=>(await post(url,{text})).messages[0].text as string
            const ack=await send('PIN : '+pin)
            if(!ack.includes(pin)||ack.includes(e.address.city)||!ack.includes(say('place',language)))throw Error('PIN follow-up')
            const street=words[i][1].replace(/,\s*$/,'')
            let reply=await send(street)
            if(!lookupCity){
              if(!reply.includes(say('city',language))||reply.includes(say('postal',language)))throw Error('City follow-up')
              reply=await send(city)
            }
            if(!reply.includes(city)||!reply.includes(pin)||!reply.includes(say('confirm',language)))throw Error('Address summary')
          }else await post(url,{text:words[i][j===4?0:j]})
          step='confirmation'
          await post(url,{text:words[i][4]})
          step='verify'
          const s=await tms.request('shipments/'+awb)
          const expected=['REATTEMPT_SCHEDULED','ADDRESS_UPDATED','RTO_CONFIRMED','PAYMENT_LINK_SENT','REATTEMPT_SCHEDULED'][j]
          if(s.timeline.filter((x:any)=>x.event===expected).length!==1)throw Error('Timeline mismatch')
          if((j===0||j===4)&&(s.next_attempt.date!==when||s.next_attempt.slot!=='morning'))throw Error()
          if(j===1&&(s.address.pincode!==pin||s.address.city!==city||!s.address.landmark||(i<2&&s.address.landmark!=='near Park')))throw Error()
          passed++;console.log(language,reason_code,'PASS')
        }catch{console.log(language,reason_code,'FAIL',step)}
      }
      if(i<3)await wait(Math.max(0,62000-(Date.now()-start)))
    }
    console.log(passed+'/20')
    if(passed!==20)process.exitCode=1
  }finally{await cleanup()}
}
main().catch(()=>{console.error('Matrix setup failed');process.exitCode=1})
