import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {start,receive} from '../src/agent.ts'
import {parseDate} from '../src/understand.ts'

const day='2026-12-27'
function chat(){
  const c=start({brand:'Wakefit',awb:randomUUID(),ndr_id:randomUUID(),attempt_no:1,reason_code:'CUSTOMER_NOT_REACHABLE',
    attempted_at:day,address:{city:'Test'},customer:{preferred_language:'en'}},'','',true)
  const send=(text:string)=>receive(c,text,{serves:async()=>true},day,async()=>undefined)
  return {c,send}
}

test('a named-date correction keeps the slot and requires a fresh confirmation',async()=>{
  const {c,send}=chat()
  await send('deliver my parcel tomorrow')
  await send('afternoon')
  assert.equal(c.draft.date,'2026-12-28')
  await send('no on 29 dec sorry')
  assert.equal(c.state,'confirm')
  assert.match(c.events.at(-1)!.text,/Tue, 29 Dec · afternoon.*Confirm/)
  assert.equal(c.misses,0)
  assert.equal(Boolean(c.plan),false)
  await send('yes')
  assert.equal(c.plan?.body.date,'2026-12-29')
  assert.equal(c.plan?.body.slot,'afternoon')
})

test('calendar dates work in either order, with ordinal suffixes, across languages and New Year',()=>{
  for(const text of ['29th December','29th of Dec. 2026','Dec 29th, 2026','29 decwmber','29 dec ko','29 दिसंबर','டிசம்பர் 29','day after romorrow']){
    assert.equal(parseDate(text,day),'2026-12-29',text)
  }
  assert.equal(parseDate('please try on 1 Jan','2026-12-30'),'2027-01-01')
  assert.equal(parseDate('January 1, 2026','2026-12-30'),'2026-01-01')
  assert.equal(parseDate('Sep 3','2026-09-02'),'2026-09-03')
  assert.equal(parseDate('29 Feb 2028','2028-02-27'),'2028-02-29')
  assert.equal(parseDate('House 29, Rose Road, 110033',day),undefined)
})

test('invalid, Sunday and out-of-window named dates cannot confirm the original booking',async()=>{
  for(const date of ['27 Dec','31 December','February 30','Dec 29, 2025']){
    const {c,send}=chat()
    await send('tomorrow afternoon')
    await send('no, on '+date)
    assert.equal(c.state,'open',date)
    assert(!c.draft.date)
    assert.equal(c.draft.slot,'afternoon')
    await send('yes')
    assert(!c.plan)
  }
})
