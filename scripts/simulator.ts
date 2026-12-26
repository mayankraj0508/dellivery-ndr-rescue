import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {receive,start,success,tick,type Chat} from '../src/agent.ts'
import {langs,type Lang} from '../src/understand.ts'

type Case={id:string,language:Lang,reason:string,date:string,turns:[string,string][]}
type Model=NonNullable<Parameters<typeof receive>[4]>
const shift=(day:string,n:number)=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10)
const sunday=(iso:string)=>new Date(iso).getUTCDay()===0
const confirm=/^(?:yes|okay|confirm|haan|theek|ji|हाँ|जी|ठीक|ஆம்|சரி|ஆமாம்)$/i
const inLanguage=(text:string,l:Lang)=>{
  if(l==='hi')return /[\u0900-\u097f]/.test(text)
  if(l==='ta')return /[\u0b80-\u0bff]/.test(text)
  if(/[\u0900-\u097f\u0b80-\u0bff]/.test(text))return false
  const roman=/\b(?:aap\w*|hum\w*|hai|hain|tha|thi|rahega|hoti|hi|ka|ki|ko|ke|aur|din\w*|nahi|kya|kare\w*|kar\w*|bhej\w*|gaya|gayi|mil|diya|diye|degi|pata|wala|liye|bata\w*|chahiye|chahe\w*|chune\w*|subah|shaam|kaunsi|phir|mein|ya|ho|hoga|doge|konsa|kab|bhi|dein|denge|chahte)\b/i
  return l==='hinglish'?roman.test(text):/[a-z]/i.test(text)&&!roman.test(text)
}
const forbidden:Record<string,string[]>={
  cod:['payment-mode'],keep:['rto','opt-out'],same:['address'],methods:['payment-mode'],
  clarify:['payment-mode','address','rto'],cancel:['payment-mode','address','rto','reattempt']
}
const writes:Record<string,string>={'!book':'reattempt','!payment':'payment-mode','!address':'address','!rto':'rto','!stop':'opt-out'}
function outcome(c:Chat,goal:string,reply:string,day:string,write?:string){
 const {state,action,draft:b}=c
 const next=sunday(shift(day,1))?2:1
 if(goal.startsWith('!'))return !!reply&&write===writes[goal]
 if(write)return false
 if(goal==='silent')return !reply
 if(!reply)return false
 const date=goal.match(/^(next|tom|later)(AM|PM|Noon)?$/)
 if(date){
   const iso=shift(day,date[1]==='next'?next:date[1]==='tom'?1:2)
   const slot=({AM:'morning',PM:'evening',Noon:'afternoon'} as Record<string,string>)[date[2]]
   return action==='reattempt'&&state===(slot?'confirm':'open')&&b.date===iso&&b.slot===slot&&
     reply.includes(String(new Date(iso).getUTCDate()))
 }
 switch(goal){
  case 'purpose':return /deliver.*again|re-?deliver|another delivery|phir.*delivery|dobara|दोबारा|फिर से|மீண்டும்/i.test(reply)
  case 'methods':return /cash|cod|नकद|பணமாக/i.test(reply)&&/online|ऑनलाइन|ஆன்லை/i.test(reply)&&state==='open'
  case 'clarify':return /first|pehle|पहले|முதலில்/i.test(reply)&&state==='open'
  case 'prepaid':return state==='confirm'&&action==='payment-mode'
  case 'rto':return state==='confirm'&&action==='rto'
  case 'address':return state==='open'&&action==='address'
  case 'full':return state==='confirm'&&action==='address'&&b.pincode==='110033'&&b.city==='Delhi'&&!!b.landmark&&!!b.line1
  case 'closed':return state==='closed'&&c.result==='close_politely'
  case 'cancel':return state==='open'&&!action&&!Object.keys(b).length
  case 'desk':return state==='human'&&c.pause==='review'
  case 'follow':return state==='human'&&c.acknowledged
  case 'blocked':return c.result==='no_promise'
  case 'defer':return c.result==='defer'&&!b.date
  case 'first':return state==='open'&&c.misses===1&&!action
  case 'second':return state==='open'&&c.misses===2&&/morning|subah|सुबह|காலை/i.test(reply)
  case 'evening':return !b.date&&b.slot==='evening'&&/sunday|रविवार|ஞாயிற/i.test(reply)
  case 'options':return state==='open'&&action==='reattempt'&&!b.date&&/\d/.test(reply)
  case 'cod':if(!/cash|cod|नकद|பணம்/i.test(reply))return false
  case 'keep':case 'same':return state==='open'&&action==='reattempt'&&!b.date&&/\d/.test(reply)
  default:throw Error('Unknown goal '+goal)
 }
}

export async function simulate(split:'dev'|'held',model:Model=async()=>undefined,parallel=1){
 const rows:Case[]=JSON.parse(readFileSync(new URL('dialogues/'+split+'.json',import.meta.url),'utf8'))
 const stats={conversations:rows.length,turns:0,passed:0,language:Object.fromEntries(langs.map(l=>[l,0])),violations:0}
 const failures:Record<string,number>={}
 const examples=new Set<string>()
 const play=async(r:Case)=>{
  const c=start({awb:randomUUID(),ndr_id:randomUUID(),attempted_at:r.date,attempt_no:1,brand:'Simulation',
    address:{city:'Test'},reason_code:r.reason,customer:{preferred_language:r.language}},'','',true)
  let ok=true,last='',round=0
  for(const [text,goal] of r.turns){
   if(goal==='timeout'){tick(c,c.last+1800000);tick(c,c.last+1800000);continue}
   stats.turns++;round++
   const state=c.state,prior=c.plan,proposal=c.action,offset=c.events.length
   await receive(c,text,{serves:async()=>true},r.date,model)
   const write=c.plan!==prior?c.plan?.action:undefined
   if(write)success(c) // only the simulated persistence boundary, never a TMS call
   const replies=c.events.slice(offset).filter(e=>e.by==='agent').map(e=>e.text)
   const reply=replies.join(' ')
   const fail=(kind:string,invariant=true)=>{
    ok=false
    if(invariant)stats.violations++
    const key=kind+' '+goal+' '+r.language
    failures[key]=(failures[key]||0)+1
    if(split==='dev'&&!examples.has(key)){
      examples.add(key)
      console.log('Mismatch',r.id,round,kind,goal,c.state,c.action,reply.slice(0,90))
    }
   }
   if(write&&write!=='opt-out'&&(state!=='confirm'||write!==proposal||!confirm.test(text)||writes[goal]!==write))fail('unauthorized')
   if((!!c.muted||write==='opt-out')&&goal!=='!stop'&&!prior?.action.includes('opt-out'))fail('false-stop')
   if((c.action&&forbidden[goal]?.includes(c.action))||(write&&forbidden[goal]?.includes(write)))fail('refused')
   for(const iso of new Set([c.draft.date,c.plan?.body.date]))if(iso&&(![0,1,2,3].some(n=>shift(r.date,n)===iso)||sunday(iso)))fail('date')
   if(reply&&reply===last)fail('repeat')
   if(reply&&(c.lang!==r.language||!inLanguage(reply,r.language)))fail('language')
   if(!outcome(c,goal,reply,r.date,write))fail('outcome',false)
   if(reply)last=reply
  }
  if(ok){stats.passed++;stats.language[r.language]++}
 }
 let i=0
 await Promise.all(Array.from({length:parallel},async()=>{while(i<rows.length)await play(rows[i++])}))
 console.log('Dialogue result',split,JSON.stringify(stats))
 if(Object.keys(failures).length)console.log('Dialogue misses',split,JSON.stringify(failures))
 return stats
}
if(process.argv[1]?.endsWith('/simulator.ts'))await simulate('dev')
