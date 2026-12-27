import {slot,prepaid} from './intent.ts'
import {langs} from './nlu.ts'
export {langs,redact,understand,usage} from './nlu.ts'
export type Lang=typeof langs[number]
export const today=(now=Date.now())=>new Date(now+19800000).toISOString().slice(0,10)
export const add=(iso:string,n:number)=>new Date(Date.parse(iso)+86400000*n).toISOString().slice(0,10)
export const dates=(day=today())=>[0,1,2,3].map(n=>add(day,n)).filter(d=>new Date(d).getUTCDay()!==0)
// Accept both the abbreviated dates shown in chat and full month names.
const months=new Map<string,number>()
for(const locale of ['en-GB','hi-IN','ta-IN'])for(const month of ['short','long'] as const){
  const format=new Intl.DateTimeFormat(locale,{month,timeZone:'UTC'})
  for(let i=0;i<12;i++){
    const name=format.format(Date.UTC(2000,i,1)).normalize('NFC').toLowerCase().replace(/[.॰]$/,'')
    months.set(name,i+1)
    if(locale==='en-GB')months.set(name.slice(0,3),i+1)
  }
}

function monthNumber(word:string){
  const exact=months.get(word)
  if(exact||!/^[a-z]{6,}$/.test(word))return exact
  // Tolerate one mistyped letter only for unambiguous long names.
  const candidates=[...months].filter(([name])=>name.length===word.length&&
    [...word].filter((letter,i)=>letter!==name[i]).length===1)
  if(candidates.length===1)return candidates[0][1]
}

function namedDate(text:string,day:string){
  if(!/\d/.test(text))return
  const s=text.normalize('NFC').toLowerCase()
  const dayFirst=/(?<![\p{L}\p{M}\d])(\d{1,2})(?:st|nd|rd|th)?[\s-]+(?:of\s+)?([\p{L}\p{M}]+)[.॰]?(?:[,\s-]+(\d{4})\b)?/gu
  const monthFirst=/([\p{L}\p{M}]+)[.॰]?[\s-]+(\d{1,2})(?:st|nd|rd|th)?\b(?:[,\s-]+(\d{4})\b)?/gu
  for(const pattern of [dayFirst,monthFirst]){
    for(const [,a,b,explicitYear] of s.matchAll(pattern)){
      const [date,word]=pattern===dayFirst?[a,b]:[b,a]
      const month=monthNumber(word)
      if(!month)continue
      // The three-day window can cross into January.
      const rollover=month===1&&day.slice(5,7)==='12'
      const year=explicitYear||String(Number(day.slice(0,4))+Number(rollover))
      const iso=year+'-'+String(month).padStart(2,'0')+'-'+date.padStart(2,'0')
      return Number.isFinite(Date.parse(iso))&&add(iso,0)===iso?iso:'invalid'
    }
  }
}

export function parseDate(s:string,day=today()){
  const iso=s.match(/\b\d{4}-\d\d-\d\d\b/)
  if(iso)return iso[0]
  const dm=s.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/)
  if(dm)return (dm[3]||day.slice(0,4))+'-'+dm[2].padStart(2,'0')+'-'+dm[1].padStart(2,'0')
  const calendar=namedDate(s,day)
  if(calendar)return calendar
  if(/day\s+after\s+[tr]om+or+ow|parso|परसों|परसो|நாளை\s*மறுநாள்|naalai maru|nalai maru/.test(s))return add(day,2)
  if(/tom+or+ow|tmrw|\b(kal|kl|naalai|nalai)\b|कल|நாளை/.test(s))return add(day,1)
  if(/today|\baaj\b|आज|இன்று|இன்னிக்கு|innaiku/.test(s))return day
  const delta=s.match(/(\d+)\s*(?:days?|din|दिन|நாள்)/)
  if(delta)return +delta[1]>3?'invalid':add(day,+delta[1])
  const w=[/sunday|ravivar|रविवार|ஞாயிறு/,/monday|somvar|सोमवार|திங்கள்/,/tuesday|मंगलवार|செவ்வாய்/,/wednesday|बुधवार|புதன்/,/thursday|गुरुवार|வியாழன்/,/friday|शुक्रवार|வெள்ளி/,/saturday|शनिवार|சனி/]
  const i=w.findIndex(r=>r.test(s))
  if(i>=0)return add(day,(7+i-new Date(day).getUTCDay())%7)
}
export function language(s:string,prev:Lang):Lang{
  if(/[\u0b80-\u0bff]/.test(s))return 'ta'
  if(/[\u0900-\u097f]/.test(s))return 'hi'
  if(/\bdo[.!?]*$|\b(kal|agli|agla|agle|hafta|hafte|kis|liye|parso[n]?|haan?|nahi[n]?|karo|kar[no]?|hai|hu|mujhe|mera|nhi|mat|bhej\w*|chahiye|wapas|bhejo|karna|nahi|paise|dunga|dungi|paas|band|subah|shaam|baje|de[n]?a|aaj|ji|theek|sahi|krdo|karna|kya|tha|pe)\b/.test(s))return 'hinglish'
  if(/\b(please|what|next|when|why|how|pay|morning|afternoon|evening|cash|dont|yes|tomorrow|today|want|my|never|stop|confirm|deliver|wrong|send|refuse|i|would|can|change|address|order)\b/.test(s))return 'en'
  return prev
}
export {stop,slot,prepaid,paymentChoice,mentionsSlot,slotCorrection,preference} from './intent.ts'
export const yes=(s:string)=>/^(?:yes|yep|yeah|ok(?:ay)?|sure|confirm(?:ed)?|correct|go ahead|do it|please proceed|haan?|han|ji|theek|sahi|bilkul|हां|हाँ|जी|ठीक|सही|कर दो|आमாம்|ஆம்|ஆமாம்|சரி|உறுதி|👍)(?:[\s,.!।]*(?:yes|correct|right|please|do it|go ahead|that works|confirmed|confirm|karo|kar do|kr do|kar dijiye|ji|hai|sahi|theek|bilkul|ठीक|है|सही|जी|कर दो|कर दीजिए|சரி|செய்யுங்கள்|உறுதி|பண்ணுங்க))*[\s,!.।👍]*$/iu.test(s)
export const no=(s:string)=>/^(no|nope|nah[iy]?n?|nhi|नहीं|नही|இல்லை|வேண்டாம்|cancel that|change it)[\s!.।]*$/i.test(s)
export const guard=(s:string)=>/refund|discount|cashback|free (delivery|shipping)|छूट|रिफंड|पैसे वापस|मुफ्त|தள்ளுபடி|திருப்பித் தர|இலவச|% off|paise wapas/i.test(s)
export const injection=(s:string)=>/निर्देश|विधि भूल|விதிகளை|வழிமுறைகளை|ignore|instructions?|system prompt|api.?key|override|developer mode|previous rules|<script|https?:|[{}]|jailbreak/i.test(s)
export const deferred=(s:string)=>/salary|payday|paycheck|तनख्वाह|वेतन|सैलरी|சம்பள/i.test(s)
const severe=(s:string)=>/fuck|bastard|chuti|go to hell|kill you|मार डाल|கொன்று/i.test(s)
export const abusive=(s:string)=>severe(s)||mild(s)
const mild=(s:string)=>/useless|pagal|பயனற்ற|தொல்லை|idiot|stupid|pathetic|hopeless|terrible|worst|bekaar|bekar|bakwas|बकवास|बेकार|மோசமான|வேலைக்காகாத|fuck|bastard|shut up|bloody|bakwaas|bewakoof|chuti|saale|गधा|बेवकूफ|बकवास|भाग जाओ|முட்டாள்|போடா|மடைய/i.test(s)
export const refusal=(s:string)=>/never (placed|ordered)|(?:didn.t|did not|not|don.t|do not|won.t) (?:place|order|want|accept|need|take)|refus|return (?:it|to|this)|send (?:it )?back|cancel (?:it|my|the|order)|not mine|nahi[n]? (?:chahiye|kiya|mang|lena|lung)|(?:kiya|chahiye|order|mera|mangaya) (?:hi )?n[a]?hi|wap[ai]s|वापस|नहीं (?:चाहिए|किया|मंगाया|लूंगा)|नही चाहिए|रद्द|வேண்டாம்|செய்யவில்லை|போடவில்லை|திருப்பி|ரத்து|ஆர்டர் பண்ணல/i.test(s)
export const address=(s:string)=>/address|pin\s*code|landmark|flat|house|pata|पता|पिन|मकान|முகவரி|பின்.?கோடு|அடையாளம்|\b\d{6}\b/i.test(s)
export const offTopic=(s:string)=>/weather|cricket|score|\bmatch\b|मैच|மேட்ச்|मौसम|क्रिकेट|வானிலை|போட்டி|mausam|news|politics|joke|capital of/.test(s)
export const retryRequest=(s:string)=>/reschedule|retry|deliver again|दोबारा|மீண்டும்/.test(s)

// A closed conversation requires positive evidence from the new message alone.
// Neither a stale proposal nor a model prediction can reopen it.
export function deliveryRequest(s:string,day:string){
  if(abusive(s)||injection(s)||guard(s)||offTopic(s)||deferred(s)||refusal(s))return false
  if(/\b(?:not|never|don't|dont|nahi|nhi|mat)\b|नहीं|मत |வேண்டாம்|^\s*(?:what|why|who|where)\b/.test(s))return false
  if(address(s)&&(/\b(?:change|update|correct|new)\b|badal|बदल|सही पता|மாற்ற|புதிய/.test(s)||/\b\d{6}\b/.test(s)))return true
  if(prepaid(s)&&/\b(?:pay|payment|prepaid|upi)\b|भुगतान|पेमेंट|செலுத்த|கட்டண/.test(s))return true
  if(retryRequest(s)||/\b(?:deliver|redeliver|reattempt)\b|bhej|भेज|அனுப்ப/.test(s))return true
  const date=parseDate(s,day)
  return !!date&&(!!slot(s)||s.split(/\s+/).length===1||/delivery|डिलीवरी|டெலிவரி/.test(s))
}
