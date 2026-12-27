import type {Understanding} from './nlu.ts'
import {address} from './understand.ts'

// These are information requests, not permission to mutate a shipment.
export function question(s:string,g?:Understanding){
  const pay=/\b(?:pay(?:ment)?s?|mode|upi|cod)\b|भुगतान|पेमेंट|பணம்|கட்டண/i.test(s)
  const change=/\b(?:change|switch|method|mode|option|badal\w*|tari\w*|kaise|how)\b|तरीक|बदल|कैसे|विकल्प|முறை|மாற்ற|எப்படி/i.test(s)
  const purpose=/\b(?:why|purpose|kis\s+(?:liye|liya)|kyu[nm]?|kisliye)\b|\b(?:for|about)\s+what\b|\bwhat\b.*\b(?:for|about|mean)\b|किस\s*(?:लिए|बारे)|क्यों|எதற்|ஏன்|எதுக்கு/i.test(s)
  const availability=/\b(?:next|soonest|earliest|available|when|agla|agli|agle|kab)\b|अगल|कब|जल्द|அடுத்த|எப்போது|விரைவ/i.test(s)
  const week=/\b(?:weeks?|weekend|haft\w*)\b|हफ्त|सप्ताह|வாரம்|வாரத்தில்/.test(s)
  const asking=/[?？]|\b(?:what|how|which|explain|help|clarify|kya|kaise)\b|क्या|என்ன/.test(s)
  if(week&&availability)return 'window'
  if(g?.dateExpression==='next_available'&&/soon|following|earlier|earliest|jaldi|पहला|जल्दी|அடுத்த/.test(s))return 'next'
  if(availability&&!pay&&(!address(s)||/\b(?:day|date|delivery)\b/.test(s)))return 'next'
  if(purpose)return 'purpose'
  if(pay&&(change||g?.paymentPreference==='change'&&asking))return 'methods'
  if(asking&&g?.intent==='question'&&/\b(?:delivery|parcel|package)\b|डिलीवरी|டெலிவரி/.test(s))return 'purpose'
  if(asking&&!pay&&g?.intent==='clarification')return 'clarify'
}

export const jointRequest=(s:string)=>/\b(?:and|also|plus|aur|bhi|then)\b|और|साथ|மற்றும்|மாற்றி|[&+]/.test(s)
export const filler=(s:string)=>/^(?:[\s.?!…]+|h+m+|um+|uh+|ok[ay]*|ह+म+्*म*|ம[ம்]+)$/iu.test(s)

export function referencedDate(s:string,offered:string[]|undefined){
  if(!offered?.length)return
  const ordinal=[/\b(first|pehla|pehli)\b|पहला|पहली|முதல்/,/\b(second|doosra|dusra|dusri)\b|दूसरा|दूसरी|இரண்டா/,/\b(third|teesra)\b|तीसरा|மூன்றா/]
  const i=ordinal.findIndex(r=>r.test(s))
  return /\blast\b|आखिरी|கடைசி/.test(s)?offered.at(-1):offered[i]
}
