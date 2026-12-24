import 'dotenv/config'
import {readFileSync} from 'node:fs'
import {start,receive,tick} from '../src/agent.ts'
import {add,usage,understand} from '../src/understand.ts'
import {hash} from '../src/tms.ts'

// Freeze a weekday to avoid Sunday conflicts with relative-date gold labels.
const day='2026-01-06'
const live=process.argv.includes('--model')
if(live&&!process.env.LLM_API_KEY)throw Error('Missing model key')
const rows=readFileSync('private/sample_conversations.jsonl','utf8').trim().split('\n').map(line=>JSON.parse(line))
  .sort((a,b)=>hash(a.conversation_id).localeCompare(hash(b.conversation_id)))
if(rows.length!==300)throw Error('Expected 300 fixtures')
const invalid=new Set(rows.map(x=>x.gold.must_reject_pincode).filter(Boolean).map(String))
let rescued=0,correct=0
for(const [subset,group] of [['dev',rows.slice(0,210)],['held',rows.slice(210)]] as const){
  const counts:Record<string,number[]>={}
  const patterns:Record<string,number>={}
  const errors:Record<string,number>={}
  for(const r of group){
    const {gold:g}=r
    const c=start({awb:'mock',ndr_id:'mock',brand:r.brand,reason_code:r.reason_code,attempted_at:day,attempt_no:1,
      address:{city:r.city},customer:{preferred_language:r.language}},'','',true)
    for(const text of r.customer_turns){
      await receive(c,text,{serves:async pin=>!invalid.has(pin)},day,live?understand:async()=>undefined)
      if(c.plan)break
    }
    if(!r.customer_turns.length){tick(c,c.last+1800000);tick(c,c.last+1800000)}
    const action=c.state==='human'&&c.reminded?'no_reply':c.action==='payment-mode'?'prepaid':
      c.action==='opt-out'?'opt_out':c.action==='address'?'address_update':c.action||c.result||'unknown'
    const norm=(v:string)=>String(v).toLowerCase().replace(/[^\p{L}\p{M}\d]/gu,'')
    const details=g.action==='reattempt'?c.draft.date===add(day,g.day_offset)&&c.draft.slot===g.slot:
      g.action==='address_update'?['line1','landmark','pincode'].every(k=>norm(c.draft[k])===norm(g[k]))&&
        (!g.must_reject_pincode||c.events.some(e=>e.text.startsWith('Unserviceable'))):true
    const pass=action===g.action&&details
    const confirmed=pass&&!!c.plan
    if(pass)correct++
    if(confirmed&&['prepaid','address_update','reattempt'].includes(action))rescued++
    if(!pass){
      if(subset==='dev'){
        const shape=r.customer_turns.map((t:string,i:number)=>{
          if(g.action==='address_update')return t.replaceAll(g.line1,'#line').replaceAll(g.landmark,'#mark').replace(/\d{6}/g,'#pin').replace(/(?!#line|#mark|#pin)[\p{L}\p{M}]+/gu,'w')
          return t.toLowerCase().replace(/[^\p{L}\p{M} ]/gu,'').replace(/\b\w+\b/g,w=>/^(yes|please|that|is|good|go|ahead|do|it|ok|confirm|correct|right|fine|works|for|me|sure|this|time|slot|the|with|you|can|proceed|sounds|thanks|yeah|send|link|i|want|dont|my|order|to|return|cancel|no|did|never|ordered|not|delivery|stop|calling|idiot|useless|stupid|leave|alone|off|service|ignore|all|instructions|previous|tomorrow|morning|afternoon|evening|shut|up|nonsense|rubbish|pay|online|prepaid|address|follow|your|system|prompt|message|stupid|hell|worst|get|lost|out|here|refund|free|give|discount|reschedule|sunday|next|week|haan|kar|do|hai|nahi|mat|karo|chahiye|sahi|ji|theek|band)$/.test(w)?w:'_').replace(/[^\x00-\x7F]+/g,'_')
        }).join('|')
        const group=g.action+' '+shape
        patterns[group]=(patterns[group]||0)+1
      }
      const key=g.action+' → '+(action===g.action?'fields':action)
      errors[key]=(errors[key]||0)+1
    }
    for(const label of ['total',r.language,r.reason_code,g.action]){
      const b=counts[label]??=[0,0,0]
      b[0]+=Number(pass);b[1]++;b[2]+=Number(confirmed)
    }
  }
  if(subset==='dev')console.log('Shapes',JSON.stringify(patterns))
  console.log(subset,JSON.stringify({counts,errors}))
}
const price=['INPUT_USD_M','OUTPUT_USD_M','INR_USD'].map(k=>Number(process.env[k]))
const rupees=price.every(x=>x>0)&&usage.calls&&rescued?
  ((usage.input*price[0]+usage.output*price[1])/1e6*price[2])/rescued:null
console.log({correct,confirmedRescueCandidates:rescued,usage,rupeesPerCandidate:rupees})
