import {contextFor} from './context.ts'
import {analysis,type Understanding} from './nlu.ts'
import {question,jointRequest,filler,referencedDate} from './questions.ts'
import {hash,intent,isPostalCity,postalCity,Tms,type Intent,type Ndr,type Action,type Payload} from './tms.ts'
import {addressParts,addressPrompt,landmarkRelation,mergeAddress} from './address.ts'
import {say} from './copy.ts'
import {normalizeSlotWords} from './intent.ts'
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
  pause?:'timeout'|'desk'|'review',resume?:'open'|'confirm',pinRejects?:number,
  codChosen?:boolean,paymentRequest?:number,offeredDates?:string[],modelFallbacks?:number,acknowledged?:boolean,expectedCity?:string,
  landmarkPhrase?:string,citySource?:'customer'|'tms'|'lookup',
  action?:Action,plan?:Intent,result?:string,misses:number,missDay?:string,closed?:number,muted?:boolean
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
  const c:Chat={_id:hash(tenant,n.ndr_id,n.attempt_no),key,n,eval:isEval,lang,codChosen:false,state:'open',rev:0,created:now,updated:now,last:now,reminded:false,events:[],draft:{},misses:0}
  event(c,'system','NDR • '+n.reason_code+' • '+n.attempted_at)
  event(c,'agent',n.brand+(p.tone==='friendly'?' 👋':'')+' · '+say(n.reason_code,lang))
  return c
}
export function pauseReason(c:Chat){
  if(c.state!=='human')return
  if(c.pause)return c.pause
  // Legacy rows may have ignored customer turns after the assignment.
  for(const e of [...c.events].reverse()){
    if(e.by==='desk'||(e.by==='system'&&e.text==='Desk took over'))return 'desk'
    if(e.by==='system'&&e.text==='Assigned to desk')return 'review'
    if(e.by==='system'&&e.text.startsWith('No response'))return 'timeout'
  }
  return 'review'
}
export function handoff(c:Chat,message='check'){
  c.pause='review';delete c.acknowledged
  c.state='human'
  event(c,'system','Assigned to desk')
  if(!c.muted)event(c,'agent',say(message,c.lang))
}
const idleMs=30*60000
export function tick(c:Chat,now=Date.now()){
  if(!['open','confirm'].includes(c.state)||c.muted||now-c.last<idleMs)return false
  if(c.reminded){
    c.pause='timeout';c.resume=c.state==='confirm'?'confirm':'open'
    c.state='human'
    event(c,'system','No response • assigned to desk',now)
  }else{
    c.reminded=true;c.last=now
    event(c,'agent',say('reminder',c.lang),now)
  }
  return true
}
function display(date:string,lang:u.Lang){
  const locale=lang==='hi'?'hi-IN':lang==='ta'?'ta-IN':'en-GB'
  const d=new Date(date)
  const weekday=d.toLocaleDateString(locale,{weekday:'short',timeZone:'UTC'})
  return weekday+', '+d.toLocaleDateString(locale,{day:'numeric',month:'short',timeZone:'UTC'})
}
function offer(c:Chat,day:string){
  const sunday=c.draft.date&&new Date(c.draft.date).getUTCDay()===0
  const options=u.dates(day)
  const following=sunday?options.filter(d=>d>c.draft.date):[]
  delete c.draft.date
  c.offeredDates=following.length?following:options
  const prompt=c.draft.slot?say(c.draft.slot,c.lang)+' · '+say('onlyDate',c.lang):say('slot',c.lang)
  event(c,'agent',(sunday?say('sunday',c.lang)+' ':'')+prompt+' · '+
    c.offeredDates.map(d=>display(d,c.lang)).join(' / '))
}
type Coverage=Pick<Tms,'serves'>&Partial<Pick<Tms,'lookupPin'>>
function mismatch(c:Chat,city:string){
  c.expectedCity=city;c.state='open'
  const msg=c.draft.pincode+' · '+city+' — '+say('mismatch',c.lang)
  if(!safe(msg))handoff(c)
  else event(c,'agent',msg)
  return false
}
const fromLookup=(c:Chat)=>c.citySource==='lookup'||c.citySource==='tms' // legacy rows
const cityKey=(name:string)=>name.trim().normalize('NFC').toLowerCase().replace(/\s+/g,' ')
async function checkPin(c:Chat,tms:Coverage){
  const pin=c.draft.pincode
  try{
    const result=tms.lookupPin?await tms.lookupPin(pin):{serviceable:await tms.serves(pin),city:postalCity(pin)}
    if(result.serviceable){
      if(result.city){
        if(c.draft.city&&cityKey(c.draft.city)!==cityKey(result.city))return mismatch(c,result.city)
        c.draft.city=result.city;c.citySource='lookup'
      }
      delete c.expectedCity
      return true
    }
  }catch{
    event(c,'system','Coverage lookup failed')
    handoff(c,'lookup');return false
  }
  const malformed=!/^[1-9]\d{5}$/.test(c.draft.pincode||'')
  if(fromLookup(c)){delete c.citySource;delete c.draft.city}
  delete c.draft.pincode
  c.state='open'
  c.pinRejects??=c.events.filter(e=>e.by==='system'&&e.text.startsWith('Unserviceable PIN rejected')).length
  event(c,'system','Unserviceable PIN rejected'+(malformed?' • invalid format':''))
  c.pinRejects++
  if(c.pinRejects>=2)handoff(c,'pinDesk')
  else event(c,'agent',say(malformed?'format':'pin',c.lang))
  return false
}
// The structured landmark is the place name. For display and actual writes
// retain the customer's full spatial description, including "near" or "behind".
export function addressPayload(c:Chat){
  return c.landmarkPhrase?{...c.draft,landmark:c.landmarkPhrase}:c.draft
}
export function describe(c:Chat){
  const b=c.action==='address'?addressPayload(c):c.draft
  const detail=c.action==='address'?[b.line1,b.landmark,b.city,b.pincode].join(', '):
    c.action==='reattempt'?display(b.date,c.lang)+' · '+say(b.slot,c.lang):''
  const payment=c.action==='reattempt'&&c.codChosen?say('codSummary',c.lang):''
  return [say(c.action!,c.lang),detail,payment].filter(Boolean).join(' · ')
}
function addressReady(c:Chat){
  const prompt=addressPrompt(addressPayload(c),c.lang)
  const text=prompt||describe(c)
  if(!safe(text)||text.length>350){handoff(c);return false}
  if(prompt){c.state='open';event(c,'agent',prompt);return false}
  return true
}
function clear(c:Chat){
  delete c.citySource;delete c.expectedCity;delete c.landmarkPhrase;delete c.offeredDates;delete c.paymentRequest
  c.state='open';c.draft={};delete c.action;delete c.plan;delete c.result
}
function commit(c:Chat){
  c.plan=intent(c.n,c.action!,c.action==='address'?addressPayload(c):c.draft)
  c.state='writing'
  event(c,'system','Intent recorded • '+c.action)
}
export async function receive(c:Chat,raw:string,tms:Coverage,day=u.today(),model=u.understand){
  if(c.muted||c.state==='stopped')return
  const s=raw.normalize('NFC').trim().toLowerCase()
  const stopping=u.stop(s)&&!u.injection(s)
  // Older redelivery drafts stored the cash acknowledgement only in the timeline.
  if(c.codChosen===undefined&&c.action==='reattempt'){
    const last=c.events.findLast(e=>e.by==='agent'&&u.langs.some(l=>
      e.text.endsWith(say('cod',l))||e.text.includes(say('payment-mode',l))))
    c.codChosen=!!last&&u.langs.some(l=>last.text.endsWith(say('cod',l)))
  }
  const offset=c.events.length
  const startOfReply=c.events.findLastIndex(e=>e.by==='customer'||e.by==='desk')
  const previous=c.events.slice(startOfReply+1).filter(e=>e.by==='agent').map(e=>e.text)
  let guess:Understanding|undefined
  if(s!=='stop'&&!u.yes(s)&&!u.no(s)){
    try{
      const value=await model(u.redact(s),contextFor(c,day))
      const parsed=analysis.safeParse(value)
      if(parsed.success)guess=parsed.data
    }catch{ /* a failed classifier must not interrupt a turn */ }
    if(!guess)c.modelFallbacks=(c.modelFallbacks||0)+1
  }
  await route(c,raw,s,tms,day,stopping,guess)
  const replies=c.events.slice(offset).filter(e=>e.by==='agent')
  if(replies.length&&(replies[0].text===previous.at(-1)||replies.map(e=>e.text).join(' ')===previous.join(' '))){
    const revised=say('retry',c.lang)+' '+replies[0].text
    if(safe(revised))replies[0].text=revised
  }
}

const greeting=(s:string)=>/^(?:hi+|hello+|hey+|good (?:morning|afternoon|evening)|namaste|namaskar|vanakkam|नमस्ते|नमस्कार|हाय|हेलो|வணக்கம்|ஹாய்|ஹலோ)(?: there| ji| जी)?[\s!?.।,👋]*$/iu.test(normalizeSlotWords(s))

async function route(c:Chat,raw:string,s:string,tms:Coverage,day:string,stopping:boolean,guess?:Understanding){
  const correction=c.state==='resolved'&&c.result==='reattempt'&&!greeting(s)&&!u.injection(s)&&(u.parseDate(s,day)||u.slot(s))
  if(c.state==='resolved'&&!stopping&&!correction)return
  const reopening=c.state==='closed'&&!stopping
  if(reopening){
    if(c.result!=='close_politely'||!u.deliveryRequest(s,day))return
    clear(c);delete c.closed;c.misses=0
    event(c,'system','Reopened for a new delivery request')
  }
  const now=Date.now()
  // A reminder moves c.last forward, but already implies a full idle interval.
  if(c.misses&&(c.reminded||now-c.last>=idleMs||day!==(c.missDay??u.today(c.last))))c.misses=0
  event(c,'customer',raw,now);c.last=now
  c.lang=u.language(s,c.lang)
  const tell=(k:string)=>event(c,'agent',say(k,c.lang))
  if(stopping){
    c.muted=true;c.action='opt-out';c.draft={};commit(c);return
  }
  if(correction){handoff(c,'booked');return}
  if(c.state==='human'){
    const reason=pauseReason(c)
    if(reason==='desk')return
    if(reason==='review'){
      if(!c.acknowledged){tell('followUp');c.acknowledged=true}
      return
    }
    // Old rows had no saved state. Only resume confirmation with a complete proposal.
    const b=c.draft
    const ready=c.action==='reattempt'?b.date&&b.slot:c.action==='address'?b.line1&&b.landmark&&b.pincode:
      c.action==='payment-mode'||c.action==='rto'
    c.state=c.resume??(ready?'confirm':'open')
    delete c.pause;delete c.resume
    event(c,'system','Customer returned after timeout')
  }
  c.reminded=false
  const p=policy(c.n.brand)
  if(!p.languages.includes(c.lang)){c.lang=p.languages[0];handoff(c);return}
  if(greeting(s)){
    // Preserve the active question across reminders without interpreting a
    // salutation as an address fragment, delivery slot or confirmation.
    const last=c.events.findLast(e=>e.by==='agent'&&!u.langs.some(l=>e.text===say('reminder',l)))?.text
    if(c.state==='confirm')event(c,'agent',describe(c)+' — '+say('confirm',c.lang))
    else if(c.action&&last){
      const prefix=say('retry',c.lang)+' '
      event(c,'agent',last.startsWith(prefix)?last.slice(prefix.length):last)
    }
    else tell(['methods','clarify'].find(k=>u.langs.some(l=>last?.endsWith(say(k,l))))??c.n.reason_code)
    return
  }
  if(u.abusive(s)){
    clear(c);c.state='closed';c.result='close_politely';c.closed=Date.now();tell('bye');return
  }
  const fallback=(blocked=false)=>{
    clear(c);c.result=blocked?'no_promise':'redirect'
    c.missDay=day
    if(++c.misses>=3){handoff(c);return}
    if(blocked)tell('no_promise')
    tell(c.misses===1?'redirect':'example')
  }
  if(u.injection(s)||u.guard(s)||u.offTopic(s)){fallback(u.guard(s));return}
  if(c.state==='confirm'&&u.no(s)){clear(c);tell('cancelled');return}
  if(u.deferred(s)){
    clear(c);c.result='defer';tell('defer');offer(c,day);return
  }
  // Legacy drafts always inherited the shipment city without checking the PIN.
  if(c.action==='address'&&!c.citySource)delete c.draft.city
  if(c.action==='address'&&c.state==='open'&&u.yes(s)){
    if(c.expectedCity)mismatch(c,c.expectedCity)
    else addressReady(c)
    return
  }
  if(c.state==='confirm'&&u.yes(s)){
    if(c.action==='payment-mode'){
      // Older chats may contain a proposal generated solely by the model.
      // Keep the originating request across informational follow-ups.
      const prior=c.paymentRequest===undefined?c.events.slice(0,-1).findLast(e=>e.by==='customer'&&!greeting(e.text.trim())):c.events[c.paymentRequest]
      const choice=u.paymentChoice(prior?.text||'')
      if(choice!=='prepaid'){
        clear(c)
        if(choice!=='cod'){tell('cancelled');return}
        if(!p.actions.includes('reattempt')){handoff(c);return}
        c.action='reattempt';c.codChosen=true;tell('cod');offer(c,day);return
      }
    }
    if(c.action==='reattempt'&&!u.dates(day).includes(c.draft.date)){
      c.state='open';offer(c,day);return
    }
    if(c.action==='address'){
      const shown=c.draft.city
      if(c.draft.pincode&&!await checkPin(c,tms))return
      if(!addressReady(c))return
      if(c.draft.city!==shown){
        event(c,'agent',describe(c)+' — '+say('confirm',c.lang));return
      }
    }
    commit(c);return
  }
  if(u.yes(s)||filler(s)){fallback();return}
  let date=u.parseDate(s,day)??referencedDate(s,c.offeredDates)
  let slot=u.slot(s)
  const rejectedSlot=!slot&&u.mentionsSlot(s)
  const payment=u.paymentChoice(s)
  // Keep the customer's payment preference out of the reattempt write payload.
  if(payment)c.codChosen=payment==='cod'
  const pref=payment==='cod'?'cod':u.preference(s)
  const addressContext=c.action==='address'||(c.n.reason_code==='ADDRESS_ISSUE'&&!c.action)
  // In an address, "next to" introduces a landmark.
  const query=addressContext&&landmarkRelation.test(s)?undefined:question(s,guess)
  const hasAddress=u.address(s)
  const multi=jointRequest(s)&&[hasAddress,!!(date||slot),payment==='prepaid'||u.refusal(s)].filter(Boolean).length>1
  if(multi&&!pref){clear(c);c.misses=0;tell('clarify');return}
  if(!pref&&!date&&!slot&&query){
    c.misses=0
    if(query==='purpose'){
      tell('purpose')
      if(c.state==='confirm')event(c,'agent',describe(c)+' — '+say('confirm',c.lang))
      else if(c.action==='address')addressReady(c)
      else if(c.draft.date)tell('onlySlot')
      else if(c.draft.slot)tell('onlyDate')
      else tell('clarify')
      return
    }
    if(query==='methods'||query==='clarify'){clear(c);tell(query);return}
    if(query==='window'){clear(c);c.action='reattempt';offer(c,day);return}
  }
  const next=query==='next'&&!pref&&!date
  if(next){
    const anchor=c.action==='reattempt'&&c.draft.date>day?c.draft.date:day
    date=u.dates(day).find(d=>d>anchor)
    if(!date){offer(c,day);c.state='open';return}
  }
  const previous=c.action==='address'?{...c.draft}:{}
  // A customer can supply a city after seeing the directory suggestion.
  if(c.expectedCity||fromLookup(c)&&previous.landmark)delete previous.city
  // Check a whole city reply before guessing which missing address field it fills.
  const pinCity=c.expectedCity||(fromLookup(c)?c.draft.city:undefined)
  const name=cityKey(s.replace(/[.,!?।]+$/u,''))
  const matchesPin=pinCity&&name===cityKey(pinCity)
  if(pinCity&&!matchesPin&&isPostalCity(name)){
    c.misses=0
    mismatch(c,pinCity);return
  }
  const parts:Payload=pinCity&&matchesPin?{city:pinCity}:addressParts(raw,previous)
  const fragment=addressContext&&Object.keys(parts).length>0&&!date&&!slot&&!u.retryRequest(s)
  // Resolve explicit instructions before consulting the model. A prediction
  // alone can never propose a payment link, even during prepaid confirmation.
  let target:Action|undefined=pref||rejectedSlot||u.slotCorrection(s)?'reattempt':
    payment==='prepaid'?'payment-mode':
    payment!=='declinedCash'&&u.refusal(s)?'rto':
    (u.address(s)&&!(date&&slot&&!/\d{6}/.test(s)))||fragment||(c.n.reason_code==='ADDRESS_ISSUE'&&!date&&/\d/.test(s))?'address':
    date||slot||u.retryRequest(s)||reopening?'reattempt':undefined
  if(!target&&payment!=='declinedCash'){
    // A suggestion can ask for missing information, never populate a
    // writeable field or propose a return based on a prediction alone.
    if(guess?.paymentPreference==='cash'&&/pay|money|paise|पैसे|பணம்/.test(s)){clear(c);tell('methods');return}
    if(guess?.intent==='refusal'||guess?.negatedItems.length){fallback();return}
    if((guess?.intent==='reschedule'||guess?.dateExpression==='vague')&&/deliver|time|slot|date|दिन|நாள்/.test(s))target='reattempt'
    else if(c.state==='open'&&c.action==='address')target='address'
  }
  if(!target){fallback();return}
  if(!p.actions.includes(target)){handoff(c);return}
  c.misses=0
  if(target!==c.action)clear(c)
  c.action=target;c.state='open'
  if(target==='reattempt'){
    if(pref)tell(pref)
    if(date){c.draft.date=date;c.offeredDates=[date]}
    if(rejectedSlot)delete c.draft.slot
    if(slot)c.draft.slot=slot
    c.draft.note='Customer confirmed'
    if(!u.dates(day).includes(c.draft.date)||!c.draft.slot){
      if(u.dates(day).includes(c.draft.date)){
        event(c,'agent',(next?say('next',c.lang)+' ':'')+display(c.draft.date,c.lang)+' · '+say('onlySlot',c.lang))
      }else{
        offer(c,day)
      }
      return
    }
  }
  if(target==='address'){
    if(parts.pincode&&c.draft.pincode&&parts.pincode!==c.draft.pincode){
      delete c.draft.city;delete c.citySource;delete c.expectedCity
    }
    if(c.expectedCity&&!parts.pincode&&!parts.landmark&&!parts.city&&/^[\p{L}\p{M} .'-]+$/u.test(raw)){
      parts.city=raw.trim()
    }
    if(parts.city)c.citySource='customer'
    if(parts.landmark){
      c.landmarkPhrase=parts.landmark
      parts.landmark=parts.landmark.replace(/^(?:near|opposite|beside|next to|behind|पास|नजदीक|सामने|அருகில்|எதிரில்)\s+|\s+(?:के पास|ke paas|அருகில்)$/gi,'').trim()||parts.landmark
    }
    c.draft=mergeAddress(c.draft,parts)
    if(pinCity&&!parts.pincode){
      if((!parts.city&&c.expectedCity)||(parts.city&&cityKey(pinCity)!==cityKey(parts.city))){
        mismatch(c,pinCity);return
      }
      delete c.expectedCity;c.citySource='lookup';c.draft.city=pinCity
    }
    if(parts.pincode&&!await checkPin(c,tms))return
    if(!addressReady(c))return
  }
  if(target==='rto')c.draft={reason:'Customer confirmed refusal'}
  if(target==='payment-mode'){
    c.draft={mode:'prepaid'}
    c.paymentRequest=c.events.findLastIndex(e=>e.by==='customer')
  }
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
