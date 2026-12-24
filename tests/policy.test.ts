import test from 'node:test'
import assert from 'node:assert/strict'
import {start,receive,policies} from '../src/agent.ts'
const n={awb:'mock',ndr_id:'mock',brand:'Demo',reason_code:'COD_NOT_READY',customer:{preferred_language:'en'},address:{city:'Test'},attempt_no:1,attempted_at:new Date().toISOString()}
const api={serves:async()=>true}
test('brand action and language limits route to desk, STOP still works',async()=>{
  policies.Demo={languages:['en'],actions:['reattempt'],tone:'friendly'}
  const c=start(n,'','',false)
  assert(c.events[1].text.includes('👋'))
  await receive(c,'pay online',api)
  assert.equal(c.state,'human')
  const other=start(n,'','',false)
  await receive(other,'कल सुबह',api)
  assert.equal(other.state,'human')
  await receive(other,'STOP',api)
  assert.equal(other.plan?.action,'opt-out')
})
