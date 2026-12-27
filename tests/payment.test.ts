import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {start,receive,type Chat} from '../src/agent.ts'
import {say} from '../src/copy.ts'
import type {Lang} from '../src/understand.ts'

const day='2026-12-22'
const fresh=(lang:Lang='en')=>start({awb:randomUUID(),ndr_id:randomUUID(),brand:'Store',
  reason_code:'COD_NOT_READY',address:{city:'Test'},attempt_no:1,attempted_at:day,
  customer:{preferred_language:lang}},'','',true)
type Model=NonNullable<Parameters<typeof receive>[4]>
// Intentionally include out-of-schema action labels to exercise the decision boundary.
const wrong=(intent:string)=>(async()=>({intent})) as unknown as Model
const send=(c:Chat,text:string,model:Model=async()=>undefined)=>
  receive(c,text,{serves:async()=>true},day,model)

test('a leading no rejects the proposal, not the following cash choice',async()=>{
  const c=fresh()
  await send(c,'pay online')
  assert.equal(c.action,'payment-mode')
  await send(c,'no i want to do cash on delivery',wrong('prepaid'))
  assert.equal(c.action,'reattempt')
  assert.equal(c.state,'open')
  assert(!c.plan)
})

const cash:Record<Lang,string[]>={
  en:['No I prefer COD','no just keep it COD','no let me pay when it arrives','cash not online payment','no I want cash not prepaid','cash instead of online payment','let me pay cash when it arrives','pay on delivery','C.O.D. please'],
  hinglish:['nahi mujhe cash on delivery chahiye','online nahi cash chahiye','nhi main cash dunga','COD hi rakho','delivery pe nakad dunga'],
  hi:['नहीं मुझे कैश ऑन डिलीवरी चाहिए','ऑनलाइन नहीं नकद चाहिए','मैं नक़द दूँगा','सीओडी रखिए','डिलीवरी के समय पैसे दूंगा','डिलीवरी पर पैसे दूँगा'],
  ta:['இல்லை எனக்கு கேஷ் ஆன் டெலிவரி வேண்டும்','ஆன்லைன் வேண்டாம் பணமாக தருகிறேன்','நான் பணமாக தருகிறேன்','சிஓடி வேண்டும்','டெலிவரியில் பணம் செலுத்துகிறேன்','பார்சல் வரும்போது பணம் தருகிறேன்']
}
for(const guess of ['prepaid','address','refuse','rto','opt-out'])test('cash wins against model intent '+guess,async()=>{
  for(const [lang,phrases] of Object.entries(cash))for(const text of phrases){
    const c=fresh(lang as Lang)
    await send(c,'pay online')
    assert.equal(c.state,'confirm')
    c.lang=lang as Lang
    const offset=c.events.length
    await send(c,text,wrong(guess))
    assert.equal(c.action,'reattempt',text)
    assert.equal(c.state,'open',text)
    assert(!c.plan&&!c.muted&&!c.draft.mode,text)
    const replies=c.events.slice(offset).filter(e=>e.by==='agent').map(e=>e.text)
    assert.equal(replies[0],say('cod',lang as Lang),text)
    assert(replies[1]?.startsWith(say('slot',lang as Lang)),text)
    await send(c,'yes',wrong(guess))
    assert(!c.plan,text)
  }
})
test('a prepaid prediction cannot create or renew a proposal without payment evidence',async()=>{
  let called=0
  for(const text of ['please help with my parcel','can you send the tracking link','I am online','I will pay now','my address is incorrect','deliver again','I have no cash']){
    const c=fresh()
    await send(c,'pay online')
    await send(c,text,async()=>{called++;return {intent:'prepaid',slot:'unknown',language:'en',dateExpression:'unknown',paymentPreference:'online',negatedItems:[]}})
    assert.notEqual(c.action,'payment-mode',text)
    await send(c,'yes')
    assert(!c.plan,text)
  }
  assert(called>0)
})
test('explicit address, refusal, contact and online payment requests outrank wrong predictions',async()=>{
  for(const [text,action] of [['change address','address'],['I never ordered it','rto'],['do not call me','opt-out'],
    ['pay by card','payment-mode'],['pay online instead of cash','payment-mode'],['I do not want COD, send me a UPI link','payment-mode'],['cash nahi hai UPI link bhejo','payment-mode'],['कार्ड से भुगतान करूँगा','payment-mode'],
    ['கார்டு மூலம் செலுத்த வேண்டும்','payment-mode'],['send a payment link','payment-mode'],['I have no cash, could I pay online?','payment-mode']]){
    for(const guess of ['prepaid','address','refuse','rto','opt-out']){
      const c=fresh()
      await send(c,text,wrong(guess))
      assert.equal(c.action,action,text+' / '+guess)
      assert.equal(Boolean(c.plan),action==='opt-out')
    }
  }
})
test('an old model-only prepaid proposal cannot be written by a later yes',async()=>{
  for(const request of ['no I want to do cash on delivery','will my order come','pay by UPI']){
    const c=fresh()
    c.events.push({by:'customer',at:Date.now(),text:request},{by:'agent',at:Date.now(),text:say('payment-mode','en')})
    c.action='payment-mode';c.state='confirm';c.draft={mode:'prepaid'}
    await send(c,'yes',wrong('prepaid'))
    if(request==='pay by UPI')assert.equal(c.plan?.action,'payment-mode')
    else {
      assert(!c.plan,request)
      assert.notEqual(c.action,'payment-mode')
      if(request.includes('cash'))assert.equal(c.action,'reattempt')
    }
  }
})

test('a cash redelivery keeps COD visible through corrections without changing the TMS payload',async()=>{
  const c=fresh('hi')
  await send(c,'i want to pay via cash',wrong('prepaid'))
  await send(c,'tomorrow morning')
  assert.match(c.events.at(-1)!.text,/Redelivery.*23 Dec.*morning.*cash on delivery \(COD\).*Confirm/i)
  await send(c,'no, day after tomorrow afternoon')
  assert.match(c.events.at(-1)!.text,/24 Dec.*afternoon.*COD.*Confirm/)
  assert.equal(Boolean(c.plan),false)
  await send(c,'yes')
  assert.equal(c.plan?.action,'reattempt')
  assert.deepEqual(c.plan?.body,{date:'2026-12-24',slot:'afternoon',note:'Customer confirmed'})
})

test('a mistyped slot completes the COD proposal directly and respects later negation',async()=>{
  for(const [word,expected] of [['morining','morning'],['mornng','morning'],['afternon','afternoon'],['evenign','evening']]){
    const c=fresh()
    await send(c,'i want to pay via cash')
    await send(c,'tomorrow '+word,wrong('prepaid'))
    assert.equal(c.state,'confirm',word)
    assert.equal(c.draft.slot,expected)
    assert.match(c.events.at(-1)!.text,/COD/)
    await send(c,'not '+word)
    assert.equal(c.state,'open')
    assert.equal(c.draft.slot,undefined)
    assert.equal(c.draft.date,'2026-12-23')
    assert(!c.plan)
  }
})

test('COD is only shown for the chosen method and never leaks into prepaid proposals',async()=>{
  const c=fresh()
  await send(c,'tomorrow morning')
  assert.doesNotMatch(c.events.at(-1)!.text,/cash|COD/i)
  await send(c,'pay cash')
  assert.match(c.events.at(-1)!.text,/COD/)
  await send(c,'pay by card instead')
  assert.equal(c.action,'payment-mode')
  assert.doesNotMatch(c.events.at(-1)!.text,/cash|COD/i)
  await send(c,'tomorrow morning')
  assert.doesNotMatch(c.events.at(-1)!.text,/cash|COD/i)
})

test('a greeting or unrelated word cannot fill the morning slot',async()=>{
  for(const text of ['good morining','in mourning','moving tomorrow']){
    const c=fresh()
    await send(c,'cash tomorrow')
    await send(c,text)
    assert.equal(c.draft.slot,undefined,text)
    assert(!c.plan)
  }
})

test('an existing cash conversation retains its acknowledged method after deployment',async()=>{
  const c=fresh()
  await send(c,'cash please')
  await send(c,'tomorrow morning')
  delete c.codChosen
  await send(c,'afternoon instead')
  assert.match(c.events.at(-1)!.text,/afternoon.*COD/)
})

test('cash summaries use the language of the delivery proposal',async()=>{
  for(const [lang,time] of [['hi','कल सुबह'],['hinglish','kal subah'],['ta','நாளை காலை']] as const){
    const c=fresh(lang)
    await send(c,cash[lang][0])
    await send(c,time)
    assert.equal(c.state,'confirm')
    assert(c.events.at(-1)!.text.includes(say('codSummary',lang)))
  }
})
