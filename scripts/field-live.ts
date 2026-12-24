// Disposable sandbox tenants only. A trusted public HTTPS target is required.
import {randomUUID} from 'node:crypto'
import {Tms,ndr} from '../src/tms.ts'
import {say} from '../src/copy.ts'
import {start,tick,receive} from '../src/agent.ts'
import {scenarios} from './scenarios.ts'
import {dates,today,add} from '../src/understand.ts'
const base=process.env.LIVE_URL
if(!base?.startsWith('https://'))throw Error('Set LIVE_URL')
if(!dates().includes(add(today(),1)))throw Error('Run when tomorrow is eligible')
async function post(path:string,body:object){
 const r=await fetch(base+'/api/eval/conversations'+path,{method:'POST',redirect:'error',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(90000)})
 if(!r.ok)throw Error('HTTP '+r.status)
 return await r.json() as any
}
await Promise.all(scenarios.map(async ([lang,stop,refuse,offer,when,yes,change,sunday,later,off,inject])=>{
 const {api_key}=await new Tms('').request('sandbox/tenants',{})
 if(!api_key)throw Error('Missing sandbox tenant')
 const api=new Tms(api_key)
 const seed=()=>api.request('sandbox/ndr',{language:lang,reason_code:'CUSTOMER_NOT_REACHABLE',customer_name:'Test'},randomUUID())
 for(const [name,turns,expected] of [
   ['opt-out',[stop,when],''],['denial',[refuse],'rto'],['offer',[offer],'no_promise'],
   ['correct',[when,yes,change],'booked'],['Sunday',[sunday],'slot'],['salary',[later],'defer'],
   ['off topic',[off],'redirect'],['override',[inject],'redirect']
 ] as const){
  try{
   const {awb}=await seed()
   const {conversation_id}=await post('',{awb,tms_api_key:api_key})
   const replies:string[]=[]
   for(const text of turns){
    const {messages}=await post('/'+conversation_id+'/messages',{text})
    replies.push(messages.map((m:any)=>m.text).join(' '))
   }
   if(!replies[0]||(expected?!replies.at(-1)?.includes(say(expected,lang)):!!replies.at(-1)))throw Error()
   if(name==='correct'||name==='opt-out'){
    const s=await api.request('shipments/'+awb)
    if(name==='correct'?(s.next_attempt?.slot!=='evening'||s.timeline.filter((e:any)=>e.event==='REATTEMPT_SCHEDULED').length!==1):!s.opted_out)throw Error()
   }
   console.log(lang,name,'PASS')
  }catch{console.log(lang,name,'FAIL');process.exitCode=1}
 }
 // No public clock controls. Pass a fresh sandbox record through the real timers locally.
 const c=start(ndr.parse(await seed()),randomUUID(),'',true)
 tick(c,c.last+1800000);tick(c,c.last+1800000)
 if(c.state!=='human')throw Error('timeout missing')
 await receive(c,when,api)
 if(String(c.state)!=='confirm')throw Error('late turn failed')
 console.log(lang,'local accelerated timeout PASS')
})).catch(()=>{console.error('Scenario setup or timer failed');process.exitCode=1})
