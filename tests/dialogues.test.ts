import {test} from 'node:test'
import assert from 'node:assert/strict'
import {simulate} from '../scripts/simulator.ts'
import {receive,start,tick} from '../src/agent.ts'
import {Gemini,counters,type Context,type Understanding} from '../src/nlu.ts'
const day='2026-12-26'
const fresh=()=>start({awb:'Private-523',ndr_id:'Case-902',reason_code:'COD_NOT_READY',brand:'Acme Shop',customer:{preferred_language:'en'},address:{city:'Private City'},attempted_at:day,attempt_no:1},'','',true)
const api={serves:async()=>true}
const value:Understanding={intent:'question',language:'en',paymentPreference:'unknown',slot:'unknown',dateExpression:'unknown',negatedItems:[]}

test('development dialogue regressions including all six states, languages and reasons',async()=>{
  const score=await simulate('dev')
  assert.equal(score.violations,0)
  assert(score.passed>=285)
})
test('every non-trivial turn receives masked recent context including address collection',async()=>{
  const c=fresh(),seen:Context[]=[],words:string[]=[]
  const send=(s:string)=>receive(c,s,api,day,async(w,ctx)=>{
    words.push(w);seen.push(ctx as Context)
    return value
  })
  await send('my address is 157 River Street, near Park, Delhi, 110033')
  await send('for what? Sam 9432100987 sam@example.org')
  assert.equal(seen[1].state,'confirm')
  assert.equal(seen[1].pendingAction,'address')
  assert.equal(seen[1].collected.pincode,'[present]')
  assert.match(seen[1].lastQuestion,/Confirm/)
  assert(seen[1].recent.length>=3)
  assert.equal(seen[1].offeredDates[1].weekday,'Monday')
  assert.doesNotMatch(JSON.stringify([seen,words]),/Acme|River|Park|Delhi|110033|Sam|9432100987|example|Private|Case-/i)
  await send('no');await send('yes');await send('STOP')
  assert.equal(seen.length,2)
})
test('unsupported model inference cannot schedule, return, mute or charge a customer',async()=>{
  for(const intent of ['refusal','reschedule','prepaid','address'] as const){
    const c=fresh()
    const send=(s:string)=>receive(c,s,api,day,async()=>({...value,intent,paymentPreference:'online',dateExpression:'tomorrow',slot:'morning'}))
    await send('I am listening');await send('yes')
    assert(!c.plan&&!c.muted)
  }
})
test('429, 503, invalid model JSON, and thrown errors fall back without proposals',async t=>{
  const saved=process.env.LLM_API_KEY
  t.after(()=>{if(saved===undefined)delete process.env.LLM_API_KEY;else process.env.LLM_API_KEY=saved})
  process.env.LLM_API_KEY='local-test'
  for(const status of [429,503,200]){
    const stats=counters()
    const model=new Gemini(stats,async()=>Response.json({candidates:[{content:{parts:[{text:'{"intent":"prepaid"}'}]}}]},{status}))
    const c=fresh()
    for(const s of ['next day','morning'])await receive(c,s,api,day,async words=>(await model.classify([{words}]))[0])
    assert.equal(stats.fallback,2)
    assert.equal(stats.requests,status===200?2:1)
    assert.equal(c.modelFallbacks,2)
    assert.equal(c.draft.date,'2026-12-28')
    assert.equal(c.state,'confirm');assert(!c.plan)
  }
  const c=fresh()
  await receive(c,'pay online',api,day,async()=>{throw Error('offline')})
  assert.equal(c.modelFallbacks,1)
  assert(!c.plan)
})
test('a purpose question preserves the pending proposal until explicit confirmation',async()=>{
  const c=fresh()
  for(const s of ['pay online','what is this for','yes'])await receive(c,s,api,day,async()=>value)
  assert.equal(c.plan?.action,'payment-mode')
})
test('a reference to an offered date needs a real offer and a customer-supplied slot',async()=>{
  const c=fresh()
  for(const text of ['try again next week','the second one','morning'])await receive(c,text,api,day,async()=>({...value,intent:'reschedule'}))
  assert.equal(c.draft.date,'2026-12-28')
  assert.equal(c.state,'confirm');assert(!c.plan)
})
test('repeated questions vary the full answer and retain the active proposal',async()=>{
  const c=fresh()
  const ask=async(s:string)=>{
    const at=c.events.length
    await receive(c,s,api,day,async()=>value)
    return c.events.slice(at).filter(e=>e.by==='agent').map(e=>e.text).join(' ')
  }
  await ask('Monday evening')
  const first=await ask('why?')
  const second=await ask('why?')
  assert.notEqual(first,second)
  assert.equal(c.state,'confirm')
})
test('the next day after a proposal is relative to the last offered date',async()=>{
  const c=fresh()
  for(const s of ['Monday afternoon','next day'])await receive(c,s,api,day,async()=>value)
  assert.equal(c.draft.date,'2026-12-29')
  assert.equal(c.draft.slot,'afternoon')
  assert(!c.plan)
})
test('English payment and slot requests switch a non-English conversation',async()=>{
  for(const text of ['pay online','next day','evening']){
    const c=fresh();c.lang='hi'
    await receive(c,text,api,day,async()=>value)
    assert.equal(c.lang,'en',text)
  }
})
test('an explicit future week overrides a model suggestion for the next available day',async()=>{
  const c=fresh()
  await receive(c,'அடுத்த வாரம் அனுப்பவும்',api,day,async()=>({...value,language:'ta',intent:'reschedule',dateExpression:'next_available'}))
  assert.equal(c.action,'reattempt')
  assert.equal(c.state,'open')
  assert.equal(c.draft.date,undefined)
  assert.deepEqual(c.offeredDates,['2026-12-26','2026-12-28','2026-12-29'])
})

test('standalone greetings restate the question without consuming fallback attempts',async()=>{
  const c=fresh()
  const send=(text:string)=>receive(c,text,api,day,async()=>undefined)
  for(const greeting of ['hi','Hello!','hey there','Good morning']){
    await send(greeting)
    assert.equal(c.misses,0)
    assert.equal(c.state,'open')
    assert.match(c.events.at(-1)!.text,/choose another delivery time/)
  }
  await send('???');await send('???');await send('hi')
  assert.equal(c.misses,2);assert.equal(c.state,'open')
  await send('???');assert.equal(c.state,'human')
})

test('greetings preserve collected fields, confirmation and payment consent',async()=>{
  const c=fresh()
  const send=(text:string)=>receive(c,text,api,day,async()=>undefined)
  await send('hi, Monday');await send('hi')
  assert.equal(c.draft.date,'2026-12-28')
  assert.match(c.events.at(-1)!.text,/Morning, afternoon or evening/)
  await send('afternoon');await send('hello')
  assert.equal(c.state,'confirm');assert.equal(Boolean(c.plan),false)
  assert.match(c.events.at(-1)!.text,/Mon, 28 Dec.*afternoon.*Confirm/)
  await send('pay online');await send('hi')
  assert.match(c.events.at(-1)!.text,/prepaid link.*Confirm/)
  await send('yes');assert.equal(c.plan?.action,'payment-mode')
})

test('fallback attempts expire after thirty minutes or a change of IST day',async()=>{
  for(const cause of ['gap','midnight','reminder']){
    const c=fresh()
    const send=(d:string)=>receive(c,'???',api,d,async()=>undefined)
    await send(day);await send(day)
    assert.equal(c.misses,2)
    if(cause==='gap')c.last-=30*60*1000
    if(cause==='reminder')tick(c,c.last+30*60*1000)
    await send(cause==='midnight'?'2026-12-27':day)
    assert.equal(c.state,'open',cause);assert.equal(c.misses,1)
    assert.match(c.events.at(-1)!.text,/I can help/)
  }
})

test('greetings after a reminder keep the partial address and repeat only the missing fields',async()=>{
  const c=fresh()
  const send=(text:string)=>receive(c,text,api,day,async()=>undefined)
  await send('change address');await send('PIN 110033')
  const draft={...c.draft},question=c.events.at(-1)!.text
  tick(c,c.last+30*60*1000)
  for(const greeting of ['hi','hello','hey']){
    await send(greeting)
    const reply=c.events.at(-1)!.text
    assert(reply.endsWith(question))
    assert((reply.match(/Please check these details/g)||[]).length<=1)
    assert.deepEqual(c.draft,draft)
    assert.equal(c.misses,0)
  }
})
