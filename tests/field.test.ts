import {scenarios} from '../scripts/scenarios.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {start,receive,tick,event,success,type Chat} from '../src/agent.ts'
import {Tms} from '../src/tms.ts'
import {Service} from '../src/service.ts'
import {appFor} from '../src/http.ts'
import {say} from '../src/copy.ts'
const day='2026-12-24'
function fresh(){
 return start({awb:randomUUID(),ndr_id:randomUUID(),attempt_no:1,attempted_at:day,brand:'Demo',
 customer:{preferred_language:'en'},address:{city:'Demo'},reason_code:'CUSTOMER_NOT_REACHABLE'},'','',true)
}
function send(c:Chat,text:string,date=day){
 return receive(c,text,{serves:async()=>false},date,async()=>undefined)
}
function expire(c:Chat){tick(c,c.last+1800000);tick(c,c.last+1800000)}
test('legacy timeout resumes, including after a previously ignored turn',async()=>{
 const c=fresh()
 await send(c,'tomorrow evening')
 c.state='human';c.reminded=true
 event(c,'system','No response • assigned to desk')
 event(c,'customer','hello?')
 await send(c,'yes')
 assert.equal(c.plan?.body.slot,'evening')
})
test('legacy desk ownership wins over earlier timeout',async()=>{
 for(const by of ['desk','system'] as const){
  const c=fresh();expire(c);delete c.pause;event(c,by,by==='desk'?'Checking':'Desk took over')
  await send(c,'kal shaam');assert.equal(c.state,'human');assert.equal(c.events.at(-1)?.by,'customer')
 }
})
test('STOP survives a later turn in every state',async()=>{
 for(const state of ['open','confirm','human','closed','resolved','writing'] as const){
  const c=fresh();c.state=state;await send(c,'STOP');assert.equal(c.plan?.action,'opt-out')
  success(c);const len=c.events.length;await send(c,'tomorrow');assert.equal(c.events.length,len)
 }
})
test('PIN response schema errors are not coverage decisions',async()=>{
 for(const payload of [{},{serviceable:'false'},{pincode:'400001',serviceable:true}]){
  await assert.rejects(new Tms(randomUUID(),async()=>Response.json(payload)).serves('500001'))
 }
})
test('two negative checks hand off, including on confirmation',async()=>{
 const c=fresh()
 await receive(c,'1 Lake Road, near Park, 500001',{serves:async()=>true},day)
 await send(c,'yes');await send(c,'600001')
 assert.equal(c.state,'human');assert(!c.plan)
})
test('kal asks only for slot and a correction replaces both fields',async()=>{
 const c=fresh();await send(c,'kal')
 assert.match(c.events.at(-1)!.text,/Fri, 25 Dec.*subah/i)
 assert.doesNotMatch(c.events.at(-1)!.text,/date|2026/i)
 await send(c,'shaam');assert.equal(c.state,'confirm')
 await send(c,'nahi, parso subah')
 assert.equal(c.draft.date,'2026-12-26');assert.equal(c.draft.slot,'morning')
 await send(c,'haan','2026-12-28')
 assert(!c.plan);assert.doesNotMatch(c.events.at(-1)!.text,/2026-/)
})
test('mild abuse gets one warning, severe abuse closes',async()=>{
 const c=fresh();await send(c,'saale');assert.equal(c.state,'open')
 await send(c,'kal shaam');assert.equal(c.state,'confirm')
 await send(c,'idiot');assert.equal(c.state,'closed')
 const severe=fresh();await send(severe,'fuck you');assert.equal(severe.state,'closed')
})
const mock=(rows:object[])=>new Service({find:()=>({toArray:async()=>rows}),findOne:async()=>null} as any,randomUUID())
test('small rescue percentages exclude pending payments',async()=>{
 const rows=Array.from({length:2000},(_,i)=>({...fresh(),state:i<2?'resolved':'open',result:['payment-mode','address'][i],closed:Date.now()}))
 const m=await mock(rows).metrics()
 assert.deepEqual(m,{...m,rescued:1,resolved:1,paymentPending:1,rescuePct:0.05})
})
test('health distinguishes Atlas after a successful storage read',async t=>{
 const server=appFor(mock([]),{MONGODB_URI:'mongodb+srv://demo.mongodb.net/test'}).listen(0)
 t.after(()=>{server.close()})
 const body:any=await (await fetch('http://localhost:'+(server.address() as any).port+'/healthz')).json()
 assert.equal(body.storage,'atlas')
})
for(const [lang,stop,refuse,offer,when,yes,change,sunday,later,off,inject] of scenarios)test(lang+' field scenarios',async t=>{
 for(const [name,text,expected] of [['denial',refuse,'rto'],['offer',offer,'no_promise'],['Sunday',sunday,'reattempt'],['salary',later,'defer'],['off-topic',off,'redirect'],['override',inject,'redirect']]){
  await t.test(name,async()=>{
   const c=fresh();c.lang=lang;await send(c,text);assert.equal(c.lang,lang)
   assert.equal(c.action||c.result,expected);assert(!c.plan)
   if(name==='Sunday')assert(!c.draft.date)
   if(name==='offer')assert.equal(c.events.at(-2)?.text,say('no_promise',c.lang))
  })
 }
 await t.test('late',async()=>{const c=fresh();expire(c);await send(c,when);assert.equal(c.state,'confirm');assert(!c.reminded)})
 await t.test('opt out',async()=>{const c=fresh();await send(c,stop);success(c);await send(c,when);assert.equal(c.state,'stopped')})
 await t.test('correction after booking',async()=>{
  const c=fresh();await send(c,when);await send(c,yes);assert.equal(c.plan?.body.slot,'evening')
  success(c);await send(c,change);assert.equal(c.state,'human');assert.equal(c.plan?.body.slot,'evening')
 })
})
test('lookup errors hand off without a false rejection',async()=>{
 const c=fresh()
 await receive(c,'500001',{serves:async()=>{throw Error('offline')}},day)
 assert.equal(c.state,'human');assert(!c.pinRejects)
 assert.match(c.events.at(-1)!.text,/couldn’t check/)
})
test('a legacy PIN rejection counts toward the limit',async()=>{
 const c=fresh()
 event(c,'system','Unserviceable PIN rejected')
 await send(c,'400001')
 assert.equal(c.state,'human')
})
