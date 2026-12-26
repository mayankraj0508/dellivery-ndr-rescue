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
const payment=/\b(?:online|upi|prepaid|pre-paid|link|card|digitally)\b|ऑनलाइन|ऑन लाइन|यूपीआई|लिंक|प्रीपेड|ஆன்லை[னண]|லிங்க்|இணைப்பு|முன்பணம்/i
const cash=/\b(?:cash|cod|nakad|pay (?:at|on) (?:the )?(?:door|arrival|delivery))\b|नकद|कैश|பணமாக|ரொக்கம்/i
const location=/\b(?:address|pata|location)\b|पता|पते|முகவரி/i
const change=/\b(?:chang\w*|updat\w*|edit\w*|modif\w*|badal\w*|correction)\b|बदल|चेंज|மாற்ற/i
const current=/\b(?:same|existing|current|old|original|keep|purana|purane|wahi|unchanged|sahi)\b|पुरान|वही|यही|पहले वाला|सही है|பழைய|அதே|இருக்கட்டும்/i
const clauses=(s:string)=>s.toLowerCase().replaceAll('’',"'").split(/[.,!?;।\n]+|\b(?:but|instead of|lekin)\b|लेकिन|ஆனால்/).map(x=>x.trim()).filter(Boolean)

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

export type Preference='keep'|'cod'|'same'
export function preference(s:string):Preference|undefined{
  let result:Preference|undefined
  for(const part of clauses(s)){
    const negated=negative.test(part)
    if(returnWords.test(part)&&negated&&!/\b(?:never ordered|did not order|don'?t want (?:it|the parcel))\b/.test(part))result='keep'
    if(location.test(part)&&((change.test(part)&&negated)||(!change.test(part)&&current.test(part)&&!negated)))result='same'
    if(payment.test(part)&&negated&&!/\b(?:no cash|cash nahi|don'?t have cash)\b/.test(part))result='cod'
    if(cash.test(part)&&!negated&&!payment.test(part)&&!/\b(?:not ready|was|had|tha|nahi)\b|नहीं था/.test(part))result='cod'
  }
  return result
}

const times=[
 ['morning',/\bmorning\b|sub[ah]+|savera|सुबह|सवेरे|காலை|kaalai/],
 ['afternoon',/afternoon|noon|dop[ae]?h?[ae]?r|दोपहर|மதிய|பிற்பகல்|mathiyam/],
 ['evening',/evening|night|sha+m|शाम|रात|மாலை|சாயங்கால|maalai/]
] as const
export const slotCorrection=(s:string)=>/(?:காலை|மாலை|மதியம்)\s+(?:வேண்டாம்|இல்லை)|(?:सुबह|शाम|दोपहर) (?:को )?नहीं चाहिए/.test(s)
export const mentionsSlot=(s:string)=>times.some(([,pattern])=>pattern.test(s))
export function slot(s:string){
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
