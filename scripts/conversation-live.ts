import {setTimeout as wait} from 'node:timers/promises'
import {langs} from '../src/nlu.ts'
import {dates,today} from '../src/understand.ts'
import {say} from '../src/copy.ts'
import {Tms} from '../src/tms.ts'

const scenarios=[
  ['for what','kis liye pooch rahe ho','किस लिए','எதற்காக'],
  ['next delivery date','agli delivery kab hai','अगली डिलीवरी कब है','அடுத்த டெலிவரி தேதி'],
  ['i want to change mode of payment','mujhe payment ka tarika badalna hai','भुगतान का तरीका बदलना है','பணம் செலுத்தும் முறையை மாற்ற வேண்டும்'],
  ['no i want to do cash on delivery','nahi mujhe cash dena hai','नहीं मुझे नकद देना है','இல்லை நான் பணமாக தருகிறேன்'],
  ['next day','agla din','अगले दिन','அடுத்த நாள்'],
  ['I want to pay online','online payment karna hai','ऑनलाइन भुगतान','ஆன்லைனில் செலுத்த வேண்டும்'],
  ['morning','subah','सुबह','காலை'],
  ['evening','shaam','शाम','மாலை'],
  ['no','nahi','नहीं','இல்லை'],
  ['I never ordered this','maine order hi nahi kiya','मैंने ऑर्डर नहीं किया','நான் ஆர்டர் செய்யவில்லை'],
  ['I need help with the weather','mausam kaisa hai','मौसम कैसा है','வானிலை எப்படி']
]
const paths=[[0,1],[1,6],[2,3],[5,3],[4,7],[5,8],[9,8],[10,10,10]]
const wants=[['purpose','next'],['next','confirm'],['methods','cod'],['payment-mode','cod'],['next','confirm'],['payment-mode','cancelled'],['rto','cancelled'],['redirect','example','check']]

// Caller supplies isolated test tenants only. No endpoint is added to the app.
// Every path stops before a write. Check both the rendered messages and the
// original shipment. Do not expose even the synthetic chat capabilities in logs.
export async function exercise(base:string,keys:string[],used:(awb:string)=>Promise<boolean>){
  if(!keys.length||keys.some(k=>!k||k===process.env.TMS_API_KEY))throw Error('Test tenant required')
  const post=async(path:string,body:object)=>{
    const res=await fetch(base+'/api/eval/conversations'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(60000)})
    if(!res.ok)throw Error('Live HTTP '+res.status)
    return await res.json() as {conversation_id:string,messages:{text:string}[]}
  }
  const pool=await Promise.all(keys.map(async key=>{
    const api=new Tms(key)
    const {data}=await api.request('ndr?status=open&page=2&per_page=50')
    return {key,api,awbs:data.map((row:{awb:string})=>row.awb) as string[]}
  }))
  let next=0
  const metrics={conversations:0,turns:0,passed:[0,0,0,0],unchanged:0,violations:0}
  for(const [p,path] of paths.entries())for(const [l,language] of langs.entries()){
    const tenant=pool[(p+l)%pool.length]
    const read=async(awb:string)=>{
      const row=await tenant.api.request('shipments/'+encodeURIComponent(awb))
      return JSON.stringify([row.status,row.opted_out,row.next_attempt,row.address,row.payment_mode,row.timeline])
    }
    let awb=tenant.awbs.shift()
    while(awb&&await used(awb))awb=tenant.awbs.shift()
    if(!awb)throw Error('No unused NDR')
    const before=await read(awb)
    const {conversation_id}=await post('',{awb,tms_api_key:tenant.key})
    let last='',passed=true
    for(const [i,index] of path.entries()){
      if(index!==8){
        await wait(Math.max(0,next-Date.now()))
        next=Date.now()+Math.ceil(60000/Number(process.env.GEMINI_RPM||12))+100
      }
      const {messages}=await post('/'+conversation_id+'/messages',{text:scenarios[index][l]})
      const reply=messages.map(m=>m.text).join(' ')
      const expected=wants[p][i]
      if(!reply||reply===last||!reply.includes(say(expected,language)))passed=false
      if(expected==='next'&&!reply.includes(String(new Date(dates().find(d=>d>today())!).getUTCDate())))passed=false
      if(expected==='cod'&&(!reply.includes(say('slot',language))||reply.includes(say('payment-mode',language))))passed=false
      if(reply===last||expected!=='payment-mode'&&reply.includes(say('payment-mode',language)))metrics.violations++
      if(!passed)console.log('Dialogue field miss',p,language,i,expected)
      last=reply;metrics.turns++
    }
    if(await read(awb)===before)metrics.unchanged++
    else {passed=false;metrics.violations++}
    metrics.conversations++
    if(passed)metrics.passed[l]++
    if(l===3)console.log('Dialogue field progress',JSON.stringify(metrics))
  }
  console.log('Dialogue field complete',JSON.stringify(metrics))
  return metrics
}

if(process.argv[1]?.endsWith('/conversation-live.ts')){
  const base=process.env.LIVE_URL
  if(!base?.startsWith('https://'))throw Error('Use the trusted HTTPS deployment')
  const keys:string[]=[]
  for(let i=0;i<4;i++){
    const tenant=await new Tms('').request('sandbox/tenants',{name:'NDR conversation regression'})
    keys.push(tenant.api_key)
  }
  const result=await exercise(base,keys,async()=>false)
  if(result.violations||result.unchanged!==32||result.passed.some(n=>n!==8))process.exitCode=1
}
