import assert from 'node:assert/strict'
import test from 'node:test'
import {randomUUID} from 'node:crypto'
import {start,handoff,receive,success,type Chat} from '../src/agent.ts'
import {Tms,intent} from '../src/tms.ts'
import {stop} from '../src/understand.ts'
import {score} from '../scripts/negation.ts'
const saturday='2026-12-26'
function fresh(){
 return start({awb:randomUUID(),ndr_id:randomUUID(),brand:'Store',reason_code:'CUSTOMER_NOT_REACHABLE',address:{city:'Demo'},attempt_no:1,attempted_at:saturday,customer:{preferred_language:'en'}},'','',true)
}
async function turn(c:Chat,text:string){
 const offset=c.events.length
 await receive(c,text,{serves:async()=>true},saturday,async()=>undefined)
 return c.events.slice(offset).filter(e=>e.by==='agent').map(e=>e.text).join(' ')
}
test('48 independent negation, contact and correction cases',async()=>assert.equal(await score(),48))
test('only communication opt-outs mute a chat permanently',async()=>{
 for(const word of ['mat karo','band karo','बंद करो','मत भेजो','stop delivery','stop the return','do not stop messaging me','பார்சலை அனுப்பாதீர்கள்'])assert(!stop(word),word)
 for(const text of ['stop','message mat karo','call band karo','मैसेज बंद करें','फोन मत करो','செய்தி அனுப்ப வேண்டாம்','அழைக்காதீர்கள்']){
  const c=fresh();await turn(c,text);assert.equal(c.plan?.action,'opt-out',text)
  success(c);await turn(c,'please deliver again');assert.equal(c.state,'stopped')
 }
})
for(const text of ['parcel wapas mat karo','cancel mat karo','return mat karo','wapas mat bhejo','पार्सल वापस मत भेजो','திருப்பி அனுப்பாதீர்கள்']){
 test('no cancellation or opt-out for '+text,async()=>{
  const c=fresh();await turn(c,'cancel my order');await turn(c,text)
  assert.equal(c.action,'reattempt');assert(!c.muted&&!c.plan)
  await turn(c,'yes');assert(!c.plan)
 })
}
for(const text of ['cash on delivery','i dont want to do the online payment','i wantt to do cash on delivery']){
 test('withdraw prepaid for '+text,async()=>{
  const c=fresh();await turn(c,'pay online')
  assert.match(await turn(c,text),/COD|cash on delivery/i)
  assert.equal(c.action,'reattempt');await turn(c,'yes');assert(!c.plan)
 })
}
test('cancel address proposal or decline changes explicitly',async()=>{
 const c=fresh();await turn(c,'change address')
 assert.match(await turn(c,'address change nahi karna'),/pata|address/i)
 assert.equal(c.action,'reattempt')
 for(const request of ['cancel my order','pay online','today morning','1 Farm Road, near Park, City: Delhi, 110033']){
  const chat=fresh();await turn(chat,request);assert.equal(chat.state,'confirm')
  assert.match(await turn(chat,'no'),/cancel/i);assert(!chat.action&&!chat.plan)
 }
})
test('automatic handoffs acknowledge once, desk control stays silent',async()=>{
 const c=fresh();handoff(c)
 await turn(c,'kya response h ab')
 assert.equal(c.events.at(-1)?.by,'agent')
 await turn(c,'hello');assert.equal(c.events.at(-1)?.by,'customer')
 const desk=fresh();desk.state='human';desk.pause='desk'
 await turn(desk,'are you there');assert.equal(desk.events.at(-1)?.by,'customer')
})
test('a Sunday slot persists and a corrected slot needs only a date',async()=>{
 const c=fresh()
 const reply=await turn(c,'kal shaam')
 assert.match(reply,/Sunday|ravivar/i);assert.match(reply,/Mon, 28 Dec/);assert.match(reply,/shaam/i)
 assert.doesNotMatch(reply,/dopahar/);assert.equal(c.draft.slot,'evening');assert(!c.draft.date)
 const correction=await turn(c,'nahi, shaam ko nahi, subah')
 assert.match(correction,/subah/i);assert.doesNotMatch(correction,/dopahar|shaam/i)
 assert.equal(c.draft.slot,'morning');await turn(c,'Monday');assert.equal(c.state,'confirm')
})
test('conflicting PIN city cannot silently become a write',async()=>{
 const c=fresh()
 const tms=new Tms(randomUUID(),async()=>Response.json({serviceable:true,city:'Delhi'}))
 await receive(c,'42 Lake Road, near Library, Darbhanga, 110033',tms,saturday)
 assert.equal(c.state,'open');assert.match(c.events.at(-1)!.text,/Delhi.*PIN|PIN.*Delhi/i)
 await receive(c,'haa',tms,saturday);assert(!c.plan)
 await receive(c,'Delhi',tms,saturday);assert.equal(c.state,'confirm')
})
test('unconfirmed 500s retain sanitized HTTP evidence and hand off without success',async()=>{
 const c=fresh(),log:string[]=[]
 const tms=new Tms(randomUUID(),async(_,init)=>init?.method==='POST'?Response.json({error:'private detail'},{status:500}):Response.json({status:'NDR',timeline:[{event:'DELIVERY_FAILED'}]}))
 await assert.rejects(tms.write(c.n.awb,intent(c.n,'address',{}),false,async()=>true,s=>log.push(s)))
 assert.match(log.join(' '),/500/);assert(!log.join(' ').includes('private detail'))
})
test('a serviceable PIN with no TMS city uses the postal directory and detects a later conflict',async()=>{
 const c=fresh(), tms=new Tms(randomUUID(),async()=>Response.json({serviceable:true}))
 const send=(s:string)=>receive(c,s,tms,saturday,async()=>undefined)
 await send('42 Lake Road, near Park, 110033')
 assert.equal(c.draft.city,'Delhi');assert.equal(c.state,'confirm')
 await send('darbhanga')
 assert(c.expectedCity);assert.match(c.events.at(-1)!.text,/Delhi.*PIN/)
 await send('haa');assert.equal(Boolean(c.plan),false)
 await send('city: Delhi');await send('haa')
 assert.equal(c.plan?.body.landmark,'near Park')
 const priority=new Tms(randomUUID(),async()=>Response.json({serviceable:true,city:'New Delhi'}))
 assert.equal((await priority.lookupPin('110033')).city,'New Delhi')
})
test('contact preferences are scoped to actual requests to stop communication',()=>{
 for(const text of ['my phone was off','phone band tha','फ़ोन बंद था','please do not stop calling','कॉल बंद मत करो','காலை வேண்டாம்','message me, do not return my order','please call me and do not cancel','do not send my parcel back','எனக்கு தகவல் சொல்லுங்கள், பார்சலை ரத்து செய்யாதீர்கள்'])assert(!stop(text),text)
 for(const text of ['please stop sending me messages','do not send any more texts','call karna band kijiye','संदेश भेजना बंद कीजिए','என்னை தொடர்பு கொள்ள வேண்டாம்'])assert(stop(text),text)
})
test('past reports about contact and negated opt-outs do not mute anyone',()=>{
 for(const text of ['No call received today','no message arrived','I got no calls','do not stop sending notifications','कॉल बंद नहीं करना','செய்தி அனுப்புவதை நிறுத்த வேண்டாம்','call mat bhoolna'])assert(!stop(text),text)
 for(const text of ['stop contacting me','please unsubscribe me','ab phone mat karna','सन्देश न भेजें','कृपया कॉल करना बंद करें','கால் பண்ணாதீங்க'])assert(stop(text),text)
})
test('a rejected slot cannot persist into a newly dated confirmation',async()=>{
 for(const text of ['Monday but not evening','Monday shaam nahi','सोमवार शाम नहीं','திங்கள் மாலை வேண்டாம்']){
  const c=fresh()
  await turn(c,'kal shaam')
  await turn(c,text)
  assert.equal(c.state,'open',text)
  assert.equal(c.action,'reattempt',text)
  assert.equal(c.draft.date,'2026-12-28',text);assert(!c.draft.slot)
  await turn(c,'yes');assert(!c.plan)
 }
})
