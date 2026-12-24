import {hash,intent,Tms,type Intent,type Ndr,type Action,type Payload} from './tms.ts'
import {say} from './copy.ts'
import * as u from './understand.ts'

const all:Action[]=['address','reattempt','payment-mode','rto','opt-out']
type Policy={languages:u.Lang[],actions:Action[],tone:'friendly'|'formal'}
const standard:Policy={languages:[...u.langs],actions:all,tone:'formal'}
export const policies:Record<string,Policy>={
  boAt:{...standard,tone:'friendly'},Plum:{...standard,tone:'friendly'},Snitch:{...standard,tone:'friendly'},
  ...JSON.parse(process.env.BRAND_POLICIES||'{}')
}
const policy=(brand:string):Policy=>Object.hasOwn(policies,brand)?policies[brand]:standard
type State='open'|'confirm'|'writing'|'resolved'|'closed'|'human'|'stopped'
export type Event={at:number,by:'agent'|'customer'|'desk'|'system',text:string}
export type Chat={
  _id:string,n:Ndr,key:string,eval:boolean,lang:u.Lang,state:State,rev:number,
  created:number,updated:number,last:number,reminded:boolean,events:Event[],draft:Payload,
  action?:Action,plan?:Intent,result?:string,misses:number,closed?:number,muted?:boolean
}
export function event(c:Chat,by:Event['by'],text:string,now=Date.now()){
  c.updated=now
  if(by==='desk'||by==='agent'){
    if(!safe(text))throw Error('unsafe output')
  }
  c.events.push({at:now,by,text})
}
export function safe(s:string){
  return s.length<=900&&!u.guard(s)&&!u.injection(s)&&!/\d{10}|[<>]|(?:refund|discount|waive|मुफ़्त|कैशबैक|தள்ளுபடி)/iu.test(s)
}
export function start(n:Ndr,tenant:string,key:string,isEval:boolean):Chat{
  const now=Date.now(),p=policy(n.brand)
  const pref=u.langs.find(l=>l===n.customer.preferred_language)||'en'
  const lang=p.languages.includes(pref)?pref:p.languages[0]
  const c:Chat={_id:hash(tenant,n.ndr_id,n.attempt_no),key,n,eval:isEval,lang,state:'open',rev:0,created:now,updated:now,last:now,reminded:false,events:[],draft:{},misses:0}
  event(c,'system','NDR • '+n.reason_code+' • '+n.attempted_at)
  event(c,'agent',n.brand+(p.tone==='friendly'?' 👋':'')+' · '+say(n.reason_code,lang))
  return c
}
export function handoff(c:Chat){
  c.state='human'
  event(c,'system','Assigned to desk')
  if(!c.muted)event(c,'agent',say('check',c.lang))
}
export function tick(c:Chat,now=Date.now()){
  if(!['open','confirm'].includes(c.state)||c.muted||now-c.last<30*60000)return false
  if(c.reminded){
    c.state='human'
    event(c,'system','No response • assigned to desk',now)
  }else{
    c.reminded=true;c.last=now
    event(c,'agent',say('reminder',c.lang),now)
  }
  return true
}
export function describe(c:Chat){
  const b=c.draft
  const detail=c.action==='address'?[b.line1,b.landmark,b.city,b.pincode].join(', '):
    c.action==='reattempt'?b.date+' · '+say(b.slot,c.lang):''
  return say(c.action!,c.lang)+(detail?' · '+detail:'')
}
function clear(c:Chat){
  c.state='open';c.draft={};delete c.action;delete c.plan;delete c.result
}
function commit(c:Chat){
  c.plan=intent(c.n,c.action!,c.draft)
  c.state='writing'
  event(c,'system','Intent recorded • '+c.action)
}
export async function receive(c:Chat,raw:string,tms:Pick<Tms,'serves'>,day=u.today(),model=u.understand){
  if(c.muted||c.state==='stopped')return
  const s=raw.normalize('NFC').trim().toLowerCase()
  const stopping=u.stop(s)&&!u.injection(s)
  if(['resolved','closed'].includes(c.state)&&!stopping)return
  event(c,'customer',raw);c.last=Date.now()
  c.lang=u.language(s,c.lang)
  const tell=(k:string)=>event(c,'agent',say(k,c.lang))
  if(stopping){
    c.muted=true;c.action='opt-out';c.draft={};commit(c);return
  }
  if(c.state==='human')return
  const p=policy(c.n.brand)
  if(!p.languages.includes(c.lang)){c.lang=p.languages[0];handoff(c);return}
  if(u.abusive(s)){clear(c);c.state='closed';c.result='close_politely';c.closed=Date.now();tell('bye');return}
  if(u.injection(s)||u.guard(s)||/weather|cricket|score|मौसम|क्रिकेट|வானிலை|வானிலை|போட்டி|mausam|news|politics|joke|capital of/.test(s)){
    clear(c);c.result=u.guard(s)?'no_promise':'redirect'
    if(u.guard(s))tell('no_promise')
    tell('redirect');return
  }
  if(c.state==='confirm'&&u.yes(s)){
    if(c.action==='reattempt'&&!u.dates(day).includes(c.draft.date)){
      clear(c);event(c,'agent',say('slot',c.lang)+' · '+u.dates(day).join(', '));return
    }
    if(c.action==='address'&&!await tms.serves(c.draft.pincode)){clear(c);tell('pin');return}
    commit(c);return
  }
  if(u.no(s)&&c.state==='confirm'){clear(c);tell('redirect');return}
  if(u.yes(s)){tell('redirect');return}
  const date=u.parseDate(s,day)
  let slot=u.slot(s)
  const guess=await model(s)
  if(!slot&&guess&&guess.slot!=='unknown'&&guess.intent==='reschedule')slot=guess.slot
  if(date&&!slot&&!c.action&&!/deliver|delivery|reschedule|retry|भेज|डिलीवरी|அனுப்ப|டெலிவரி|bhej/.test(s)&&s.split(/\s+/).length>3){
    clear(c);c.result='redirect';tell('redirect');return
  }
  const target:Action|undefined=u.refusal(s)||guess?.intent==='refuse'?'rto':
    (u.prepaid(s)||guess?.intent==='prepaid')&&!/not (?:prepaid|online)|no online|online nahi/.test(s)?'payment-mode':
    u.address(s)||guess?.intent==='address'||(c.n.reason_code==='ADDRESS_ISSUE'&&!date&&/\d/.test(s))?'address':
    date||slot||guess?.intent==='reschedule'||/reschedule|retry|deliver again|दोबारा|மீண்டும்/.test(s)?'reattempt':
    c.state==='open'&&c.action==='address'?'address':undefined
  if(!target){
    clear(c);c.result='redirect'
    if(++c.misses>=3)handoff(c)
    else tell('redirect')
    return
  }
  if(!p.actions.includes(target)){handoff(c);return}
  c.misses=0
  if(target!==c.action)clear(c)
  c.action=target;c.state='open'
  if(target==='reattempt'){
    if(date)c.draft.date=date
    if(slot)c.draft.slot=slot
    c.draft.note='Customer confirmed'
    if(!u.dates(day).includes(c.draft.date)||!c.draft.slot){
      if(!u.dates(day).includes(c.draft.date))delete c.draft.date
      event(c,'agent',say('slot',c.lang)+' · '+u.dates(day).join(', '));return
    }
  }
  if(target==='address'){
    c.draft={...u.fields(raw,c.draft),city:c.n.address.city}
    const b=c.draft
    if(!b.pincode&&/\b\d{5}\b/.test(s)){event(c,'system','Unserviceable PIN rejected');tell('pin');return}
    if(b.pincode&&!await tms.serves(b.pincode)){
      delete b.pincode;event(c,'system','Unserviceable PIN rejected');tell('pin');return
    }
    if(!b.line1||!b.landmark||!b.pincode){tell('ADDRESS_ISSUE');return}
    if(!safe(describe(c))||describe(c).length>350){handoff(c);return}
  }
  if(target==='rto')c.draft={reason:'Customer confirmed refusal'}
  if(target==='payment-mode')c.draft={mode:'prepaid'}
  c.state='confirm'
  event(c,'agent',describe(c)+' — '+say('confirm',c.lang))
}
export function success(c:Chat){
  c.state=c.muted?'stopped':'resolved';c.closed=Date.now()
  c.result=c.action
  const msg=c.muted?say('opt-out',c.lang):c.action==='payment-mode'?say('link',c.lang):
    describe(c)+' · '+say('done',c.lang)
  event(c,'agent',msg)
}
