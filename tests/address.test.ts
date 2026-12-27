import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {addressPayload,start,receive,type Chat} from '../src/agent.ts'

import {say} from '../src/copy.ts'
import type {Lang} from '../src/understand.ts'

function chat(lang:Lang='en'){
  return start({awb:randomUUID(),ndr_id:randomUUID(),attempted_at:'2026-12-24',attempt_no:1,
    reason_code:'ADDRESS_ISSUE',brand:'Store',address:{city:'Mumbai'},customer:{preferred_language:lang}},'','',true)
}
function api(city?:()=>string|undefined){
  return {serves:async()=>true,lookupPin:async()=>({serviceable:true,city:city?.()})}
}

async function turn(c:Chat,text:string,tms=api()){
  await receive(c,text,tms,'2026-12-24',async()=>undefined)
  return c.events.at(-1)!.text
}
test('PIN lookup city takes priority and near survives into the confirmed payload',async()=>{
  const c=chat(),tms=api(()=>'Delhi')
  const reply=await turn(c,'42 Lake Road, near Library, Mumbai, 110033',tms)
  assert.match(reply,/Delhi.*PIN/);assert.equal(c.state,'open')
  assert.match(await turn(c,'Delhi',tms),/42 Lake Road, near Library, Delhi, 110033/)
  await turn(c,'yes',tms)
  assert.deepEqual(c.plan?.body,{line1:'42 Lake Road',landmark:'near Library',city:'Delhi',pincode:'110033'})
})
test('PIN alone is acknowledged, no old city, only missing fields are requested',async()=>{
  const c=chat()
  const pin=await turn(c,'PIN : 110033')
  assert.match(pin,/110033/);assert.doesNotMatch(pin,/Mumbai|and PIN|couldn’t find/i)
  assert.match(pin,/city/i)
  const street=await turn(c,'42 Lake Road')
  assert.match(street,/42 Lake Road/);assert.doesNotMatch(street,/house number|and PIN/i)
  const landmark=await turn(c,'near Library')
  assert.match(landmark,/city/i);assert.doesNotMatch(landmark,/landmark|house number|Mumbai/i)
  assert.equal(c.state,'open')
  await turn(c,'yes');assert.equal(c.state,'open')
  assert.match(await turn(c,'New Delhi'),/near Library, New Delhi, 110033/)
  await turn(c,'yes')
  assert.equal(c.plan?.body.city,'New Delhi')
})
test('all 24 orders of independent parts converge to the same proposal',async()=>{
  function* permute(xs:string[]):Generator<string[]>{
    if(!xs.length)yield []
    for(const x of xs)for(const tail of permute(xs.filter(y=>x!==y)))yield [x,...tail]
  }
  for(const parts of permute(['Delhi','near City Library','42 Model Road','110033'])){
    const c=chat()
    for(const part of parts)await turn(c,part)
    assert.deepEqual(addressPayload(c),{city:'Delhi',landmark:'near City Library',line1:'42 Model Road',pincode:'110033'},parts.join(' | '))
    assert.equal(c.state,'confirm')
  }
})
test('a replacement PIN clears a previous city, and a new TMS city requires reconfirmation',async()=>{
  const c=chat()
  await turn(c,'16 Elm Road, near Clinic, Bengaluru, 560002')
  assert.equal(c.state,'confirm')
  assert.match(await turn(c,'PIN: 110033'),/city/i)
  assert(!c.draft.city)
  await turn(c,'city: New Delhi')
  const tms=api(()=>'Delhi')
  assert.match(await turn(c,'yes',tms),/Delhi.*PIN/);assert.equal(Boolean(c.plan),false)
  assert.match(await turn(c,'Delhi',tms),/near Clinic, Delhi, 110033/)
  assert.equal(c.state,'confirm');assert.equal(Boolean(c.plan),false)
  await turn(c,'yes',tms);assert.equal(c.plan?.body.city,'Delhi')
})
test('a legacy pending address cannot write the inherited city on yes',async()=>{
  const c=chat()
  c.state='confirm';c.action='address'
  c.draft={line1:'1 Lake Road',landmark:'Park',city:'Mumbai',pincode:'110033'}
  assert.match(await turn(c,'yes'),/city/i)
  assert(!c.plan);assert.equal(c.state,'open');assert(!c.draft.city)
})
test('split house and street, labeled corrections and PIN-only repairs retain accepted fields',async()=>{
  const c=chat()
  await turn(c,'House no: 12')
  await turn(c,'Street: Station Road')
  await turn(c,'Landmark: near Clock Tower')
  await turn(c,'City: New Delhi')
  await turn(c,'110033 this is my pincode')
  assert.equal(c.state,'confirm')
  assert.match(await turn(c,'City: Delhi'),/12 Station Road, near Clock Tower, Delhi, 110033/)
})
for(const [lang,fragment,cityWord] of [['hinglish','pincode 110033','shehar'],['hi','पिन 110033','शहर'],['ta','பின்கோடு 110033','நகர']] as const){
  test(lang+' partial address reply stays in language',async()=>{
    const c=chat(lang),reply=await turn(c,fragment)
    assert.match(reply,/110033/)
    assert(reply.includes(cityWord),reply)
  })
}
test('a comma-separated flat and street remain one line while waiting for the city',async()=>{
  const c=chat()
  await turn(c,'Flat 37, Blue Tower, Sector 8, near the park, 110033')
  assert.deepEqual(addressPayload(c),{line1:'Flat 37, Blue Tower, Sector 8',landmark:'near the park',pincode:'110033'})
  await turn(c,'Delhi')
  assert.equal(c.state,'confirm')
})
test('PIN-only filler words never become a city or overwrite existing fields',async()=>{
  const c=chat()
  await turn(c,'my PIN is 110033')
  assert.deepEqual({...c.draft},{pincode:'110033'})
  await turn(c,'house 38, Pine Road, near the station')
  assert.equal(c.draft.line1,'house 38, Pine Road')
  assert.equal(c.state,'open')
})
test('address intent and acknowledgements are not cities',async()=>{
  const c=chat()
  await turn(c,'I need to update my address')
  await turn(c,'my pincode is 110033')
  await turn(c,'no')
  assert.deepEqual({...c.draft},{pincode:'110033'})
  await turn(c,'my city is New Delhi')
  assert.equal(c.draft.city,'New Delhi')
})
test('a TMS city is acknowledged without asking for it, and is removed for a different PIN',async()=>{
  const c=chat()
  const reply=await turn(c,'PIN 110033',api(()=>'Delhi'))
  assert.match(reply,/Delhi/);assert.doesNotMatch(reply,/city/i)
  await turn(c,'near the station')
  assert.match(await turn(c,'400013'),/city/i)
  assert(!c.draft.city)
  assert.equal(addressPayload(c).landmark,'near the station')
})

test('a known city cannot fill the missing landmark after a PIN lookup',async()=>{
  const c=chat()
  const send=async(text:string)=>{
    await receive(c,text,{serves:async()=>true},'2026-12-24',async()=>undefined)
    return c.events.at(-1)!.text
  }
  await send('PIN 110033')
  assert.match(await send('42 Lake Road'),/send your landmark/i)
  const before={...c.draft}
  assert.match(await send('darbhanga'),/110033.*Delhi.*correct city or PIN/)
  assert.deepEqual(c.draft,before)
  assert.equal(c.state,'open')
  assert.equal(c.landmarkPhrase,undefined)
  await send('yes')
  assert.equal(Boolean(c.plan),false)
  assert.match(await send('Delhi'),/send your landmark/i)
  assert.match(await send('near Delhi Public School'),/near Delhi Public School.*Delhi.*110033/)
  await send('yes')
  assert.deepEqual(c.plan?.body,{line1:'42 Lake Road',landmark:'near Delhi Public School',city:'Delhi',pincode:'110033'})
})

for(const lang of ['en','hinglish','hi','ta'] as const){
  test(lang+' asks for the correct city or PIN and preserves a partial street address',async()=>{
    const c=chat(lang),tms=api(()=>'Delhi')
    await turn(c,'110033',tms)
    await turn(c,'House 12',tms)
    const draft={...c.draft}
    const reply=await turn(c,'  BeNgAlUrU. ',tms)
    assert(reply.includes(say('mismatch',lang)),reply)
    assert.deepEqual(c.draft,draft)
    assert(!c.draft.street&&!c.draft.landmark&&!c.plan)
    await turn(c,'opposite Darbhanga',tms)
    assert.equal(addressPayload(c).landmark,'opposite Darbhanga')
    assert.equal(c.expectedCity,'Delhi')
    await turn(c,'560001',api(()=>'Bengaluru'))
    assert.equal(c.draft.city,'Bengaluru')
    assert.equal(c.expectedCity,undefined)
    assert.equal(c.draft.house,'12')
  })
}

test('only whole city names trigger a conflict, never landmark descriptions or street names',async()=>{
  for(const place of ['near Delhi Public School','opposite Darbhanga','beside Kolkata Market','behind Chennai Central','next to Jaipur','Clock Tower']){
    const c=chat(),tms=api(()=>'Delhi')
    await turn(c,'110033',tms)
    await turn(c,'12 Mumbai Road',tms)
    await turn(c,place,tms)
    assert.equal(c.state,'confirm',place)
    assert.equal(c.draft.line1,'12 Mumbai Road')
    assert.equal(addressPayload(c).landmark,place)
  }
})
