// Supplemental check only. The untouched pack has no customer city answers.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {start,receive} from '../src/agent.ts'
import {say} from '../src/copy.ts'

const rows=readFileSync('private/sample_conversations.jsonl','utf8').trim().split('\n')
let passed=0
for(const line of rows){
  const r=JSON.parse(line)
  if(r.gold.action!=='address_update')continue
  const day='2026-01-06'
  const c=start({awb:'mock',ndr_id:'mock',brand:r.brand,reason_code:r.reason_code,
    attempted_at:day,attempt_no:1,address:{city:r.city},customer:{preferred_language:r.language}},'','',true)
  const serves=async(pin:string)=>/^[1-9]\d{5}$/.test(pin)
  const send=(text:string)=>receive(c,text,{serves,lookupPin:async pin=>({serviceable:await serves(pin)})},day,async()=>undefined)
  for(const turn of r.customer_turns)await send(turn)
  assert.equal(c.state,'open')
  assert(!c.draft.city);assert.equal(Boolean(c.plan),false)
  assert(c.events.at(-1)?.text.includes(say('city',c.lang)))
  assert(c.draft.line1===r.gold.line1&&c.draft.pincode===r.gold.pincode)
  assert(c.draft.landmark.includes(r.gold.landmark))
  if(r.gold.must_reject_pincode)assert(c.events.some(e=>e.text.startsWith('Unserviceable PIN')))
  await send('City: Sample Town')
  assert.equal(c.state,'confirm')
  assert(c.events.at(-1)?.text.includes('Sample Town'))
  await send(r.customer_turns.at(-1))
  assert.equal(c.plan?.body.city, 'Sample Town')
  passed++
}
assert.equal(passed,55)
console.log(passed,'address flows completed after a synthetic customer city and fresh confirmation')
