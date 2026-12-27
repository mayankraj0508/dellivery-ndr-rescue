// Detect what is being negated before testing isolated action keywords.
// Contact preferences have their own vocabulary, separate from shipment instructions.
// Match directives with a communication object, not an unrelated negative
// elsewhere in the same sentence ("my phone was off", "call me, don't cancel").
const englishContact=/\b(?:stop|quit|no more|no further|never|do not|don'?t|unsubscribe from|opt out of)\s+(?:(?:all|any|your|further|sending|send|making|me|please|these|more|delivery|phone|text)\s+){0,4}(?:calls?|calling|texts?|texting|messages?|messaging|sms|msgs?|contact(?:ing)?|notifications?|whatsapp)\b/i
const romanContact=/\b(?:calls?|calling|phone|messages?|messaging|sms|msgs?|whatsapp|contact|texts?)\s+(?:(?:karna|bhejna|ab|mujhe|karo|karne|aana|bilkul)\s+)*(?:mat(?:\s+(?:kar|kr|bhej|ki)\w*|$)|band\s+(?:kar|ki|kr)\w*|nahi chahiye)\b/i
const hindiContact=/(?:मैसेज|संदेश|सन्देश|कॉल|फोन|फ़ोन|संपर्क|एसएमएस)\s*(?:(?:भेजना|करना|मुझे|अब|कभी)\s+)*(?:मत\s*(?:कर|कीज|भेज)|बंद\s*(?:कर|कीज)|न\s+(?:कर|भेज)|रोक|नहीं चाहिए)/
const tamilContact=/(?:செய்தி|தொடர்பு|கால்(?=\s)|மெசேஜ்|அழைப்ப)[^,.!?]{0,22}(?:நிறுத்த|வேண்டா|அனுப்பாத|செய்யாத|பண்ணாத|கொள்ளாத)|அழைக்காத|அழைக்க\s+வேண்டா/
const returnWords=/\b(?:return\w*|cancel\w*|wap[ai]s|rto|send\b[^,.]*\bback)\b|वापस|रद्द|कैंसल|ரத்து|திருப்பி/i
const negative=/\b(?:no|not|never|don'?t|won'?t|wouldn'?t|can'?t|cannot|without|mat|nahi[n]?|nhi|na|avoid|skip|refuse|decline|stop)\b|नहीं|नही|मत|(?:^|\s)न (?:कर|भेज|बदल)|வேண்டா|இல்லை|அனுப்பாத|செய்யாத|மாற்றாத|மாட்டேன்|விருப்பமில்லை/i
const cash=/\b(?:cash|cod|nakad|nagad|pay(?:ment)? (?:(?:at|on|upon) (?:the )?(?:door|arrival|delivery)|when (?:it|the parcel|the order) (?:arrives|comes))|delivery (?:pe|par) (?:paisa|paise|pay))\b|नक़?द|नगद|कैश|सी\s*ओ\s*डी|डिलीवरी (?:पर|के समय) (?:पैसे|भुगतान)|பணமாக|ரொக்க|கேஷ்|சி\s*ஓ\s*டி|(?:டெலிவரி(?:யில்|யின்போது)?|வரும்போது|வந்ததும்)\s*பணம்/i
const online=/\bonline\b|ऑनलाइन|ऑन लाइन|ऑनलाईन|ஆன்லை[னண]/i
const paymentWords=/\b(?:pay(?:ing|ment|ments)?|paid|paisa|paise|bharna|karna|kar do)\b|भुगतान|पेमेंट|भर|पैसे|செலுத்த|பணம்|கட்டண/i
const digitalMethod=/\b(?:upi|pre-?paid|prepay|card)\b|यूपीआई|कार्ड|प्रीपेड|யுபிஐ|கார்ட|அட்டை|முன்பணம்/i
const link=/\blink\b|लिंक|லிங்க்|இணைப்பு/i
// "Online" availability and a tracking link are not payment requests.
function requestsDigitalPayment(s:string){
  return digitalMethod.test(s)||/^(?:online|ऑनलाइन|ஆன்லைன்)[.!?]*$/i.test(s)||
    (online.test(s)||link.test(s))&&paymentWords.test(s)
}
const location=/\b(?:address|pata|location)\b|पता|पते|முகவரி/i
const change=/\b(?:chang\w*|updat\w*|edit\w*|modif\w*|badal\w*|correction)\b|बदल|चेंज|மாற்ற/i
const current=/\b(?:same|existing|current|old|original|keep|purana|purane|wahi|unchanged|sahi)\b|पुरान|वही|यही|पहले वाला|सही है|பழைய|அதே|இருக்கட்டும்/i
const clauses=(s:string)=>s.toLowerCase().replaceAll('’',"'").split(/[.,!?;।\n]+|\b(?:but|lekin)\b|लेकिन|ஆனால்/).map(x=>x.trim()).filter(Boolean)

export function stop(s:string){
  return clauses(s).some(part=>{
    if(/^(?:(?:please|kindly) )?(?:stop|unsubscribe(?: me)?|opt[ -]?out|நிறுத்தவும்)(?: please| now)?$/.test(part))return true
    if(/\b(?:don'?t|do not|never|not) (?:stop|unsubscribe)|(?:band|बंद) (?:mat|मत)|நிறுத்த வேண்டாம்/.test(part))return false
    // An explicit opt-out command may have a second imperative to cease sending.
    if(/^(?:please )?(?:stop|unsubscribe|opt[ -]?out)\s+(?:(?:bhejna|karna|भेजना|करना)\s+)?(?:band|बंद)\s+(?:kar|ki|कर|की)[\p{L}\p{M}]*$/u.test(part))return true
    if(/^(?:please )?no (?:calls?|messages?|texts?|notifications?|sms)(?: please| anymore)?$/.test(part))return true
    return englishContact.test(part)||romanContact.test(part)||hindiContact.test(part)||tamilContact.test(part)
  })
}

function mentionsDigital(s:string){
  return digitalMethod.test(s)||online.test(s)||link.test(s)
}

// Determine which method the negative belongs to. English often places it
// before the method, while Hindi and Tamil commonly place it afterwards.
function choosesCash(part:string,match:RegExpExecArray){
  const before=part.slice(0,match.index)
  const after=part.slice(match.index+match[0].length)
  if(/\b(?:instead of|rather than|over)\s*$/.test(before))return false
  if(/\b(?:was|had|tha|yesterday|not ready)\b|नहीं था/.test(part))return false
  if(!mentionsDigital(before)&&/(?:\b(?:no|not|without|never|don'?t|can'?t|cannot|didn'?t|won'?t)\b|नहीं|இல்லை)/.test(before))return false
  if(/^\s*(?:is |was |hai |mere paas )?(?:nahin?\b|nhi\b|नहीं|இல்லை|வேண்டாம்)/.test(after))return false
  return !/^\s*(?:is )?not\b/.test(after)||mentionsDigital(after)
}

export function paymentChoice(s:string):'cod'|'prepaid'|'declinedCash'|undefined{
  const normalized=s.normalize('NFC').trim().toLowerCase().replace(/\bc[.\s-]+o[.\s-]+d\b/gi,'cod')
  let declinedCash=false
  for(const clause of clauses(normalized)){
    // A response particle before a new request rejects the previous proposal.
    // Keep negation attached to a method ("no cash", "cash nahi hai").
    const part=clause.replace(/^(?:no|nope|nahin?|nhi|नहीं|नही|இல்லை)\s+(?=i\b|we\b|please\b|just\b|keep\b|let me\b|main\b|mai\b|mujhe\b|mera\b|मैं|मुझे|हम|எனக்கு|நான்)/,'')
    const match=cash.exec(part)
    if(match){
      if(choosesCash(part,match))return 'cod'
      declinedCash=true
    }else if(negative.test(part)&&mentionsDigital(part))return 'cod'
  }
  if(requestsDigitalPayment(normalized))return 'prepaid'
  if(declinedCash)return 'declinedCash'
}

export const prepaid=(s:string)=>paymentChoice(s)==='prepaid'

export function preference(s:string){
  let result:'keep'|'same'|undefined
  for(const part of clauses(s)){
    const negated=negative.test(part)
    if(returnWords.test(part)&&negated&&!/\b(?:never ordered|did not order|don'?t want (?:it|the parcel))\b/.test(part))result='keep'
    if(location.test(part)&&((change.test(part)&&negated)||(!change.test(part)&&current.test(part)&&!negated)))result='same'
  }
  return result
}

const times=[
 ['morning',/\bmorning\b|sub[ah]+|savera|सुबह|सवेरे|காலை|kaalai/],
 ['afternoon',/afternoon|noon|dop[ae]?h?[ae]?r|दोपहर|மதிய|பிற்பகல்|mathiyam/],
 ['evening',/eve?ning|night|sha+m|शाम|रात|மாலை|சாயங்கால|maalai/]
] as const
// Only repair whole slot words with a stable prefix and one extra,
// missing or transposed letter. Keep negations and punctuation intact.
export function normalizeSlotWords(s:string){
  return s.replace(/\b[a-z]{6,10}\b/g,word=>{
    for(const [name] of times){
      if(!word.startsWith(name.slice(0,3))||word===name)continue
      const longer=word.length>name.length?word:name
      const shorter=longer===word?name:word
      for(let i=3;i<longer.length;i++){
        if(longer.slice(0,i)+longer.slice(i+1)===shorter)return name
        if(i+1<longer.length&&longer.slice(0,i)+longer[i+1]+longer[i]+longer.slice(i+2)===shorter)return name
      }
    }
    return word
  })
}
export const slotCorrection=(s:string)=>/(?:காலை|மாலை|மதியம்)\s+(?:வேண்டாம்|இல்லை)|(?:सुबह|शाम|दोपहर) (?:को )?नहीं चाहिए/.test(s)
export function mentionsSlot(s:string){
  const normalized=normalizeSlotWords(s)
  return times.some(([,pattern])=>pattern.test(normalized))
}
export function slot(s:string){
  s=normalizeSlotWords(s)
  const mentions=times.flatMap(([name,pattern])=>{
    const m=pattern.exec(s)
    return m?[{name,at:m.index,end:m.index+m[0].length}]:[]
  }).sort((a,b)=>a.at-b.at)
  if(!mentions.length)return
  if(mentions.length===1){
    const m=mentions[0]
    if(/(?:\bnot|instead of|rather than|except)\s*$/i.test(s.slice(0,m.at))||
      /^\s*(?:(?:ko|को)\s+)?(?:nahi|nhi|नहीं|வேண்டாம்|இல்லை)/.test(s.slice(m.end)))return
    return m.name
  }
  const last=mentions.at(-1)!,before=s.slice(mentions.at(-2)!.end,last.at)
  // English generally puts negation before the rejected slot. Hindi and
  // Tamil commonly put it after. The replacement is otherwise the last slot.
  if(/\b(?:not|instead of|rather than)\s*$/i.test(before)||/^\s*(?:nahi|नहीं|வேண்டாம்|இல்லை)/.test(s.slice(last.end)))return mentions.at(-2)!.name
  return last.name
}
