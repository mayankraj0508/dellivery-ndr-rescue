import type {Payload} from './tms.ts'
import {say} from './copy.ts'
import {no,type Lang} from './understand.ts'

const pinField=/(?:(?:pin(?:\s*code)?|पिन(?:\s*कोड)?|பின்(?:கோடு)?|அஞ்சல் குறியீடு)\s*(?:is|hai|[:=-])?\s*)?\b(\d{5,6})\b/i
const cityLabel=/^(?:(?:my|mera|मेरे|मेरा|என்)\s+)?(?:city\b|town\b|shehar\b|shahar\b|शहर|नगर|நகரம்|ஊர்)\s*(?:is\b|hai\b|[:=-])?\s*/i
const placeLabel=/^(?:landmark|लैंडमार्क|அடையாளம்)\s*(?:is\b|hai\b|[:=-])?\s*/i
export const landmarkRelation=/^(?:(?:near|opposite|beside|next to|behind|पास|नजदीक|सामने|அருகில்|எதிரில்)\s+.+)|\s+(?:के पास|ke paas|அருகில்)$/i
const streetLabel=/^(?:street|road|gali|गली|தெரு)\s*[:=-]\s*/i
const streetName=/\b(?:road|rd|street|lane|avenue|nagar|colony|society|apartments|marg|gali)\b|सड़क|गली|சாலை|தெரு/i
const numberLabel=/^(?:house|flat|plot|door|मकान|வீட்டு)\s*(?:number|no\.?|नंबर|எண்)?\s*[:=-]?\s*/i
const locality=/^[\p{L}\p{M}][\p{L}\p{M} .'-]{1,70}$/u
const filler=/^(?:my|mera|mere|मेरा|என்|sorry|it is|hai|है|माफ़ कीजिए|மன்னிக்கவும்|updated|this is my (?:pin|pincode)|please|hello|hi|ok|thanks?|address|wrong address|change my address)$/i

// Parse only this turn. Never infer a city from the shipment or from a PIN prefix.
export function addressParts(raw:string,old:Payload){
  const fields:Payload={}
  if(no(raw.trim()))return fields
  // A bare request to edit an address is not a place name.
  if(!/\d|[:,]/.test(raw)&&/(?:address|pata|पता|முகவரி)/i.test(raw)&&
    /chang|edit|update|bad[al]|बदल|மாற்ற/i.test(raw))return fields
  const pin=raw.match(pinField)
  if(pin)fields.pincode=pin[1]
  const text=raw.replace(pinField,' ').trim()
    .replace(/^.*?[।.]\s+(?=[^।.]*\d)/u,'')
    .replace(/^(?:it is|it's|(?:my |full |correct |new )?address|புதிய முகவரி|முகவரி|सही पता|पता|(?:mera )?pata)\s*(?:is\b|hai\b|[:=-])?\s*/i,'')
    .replace(/\s+(?=(?:landmark|लैंडमार्क|அடையாளம்|city\b|शहर|நகரம்)\s*[:=-])/ig,', ')
    .replace(/(\d[^,\n]*?)\s+((?:near|opposite|beside|next to|behind)\s+)/i,'$1, $2')
  const parts=text.split(/[,;\n]+/).map(x=>x.replace(/^[\s.:-]+|[\s.।-]+$/g,'')).filter(x=>x&&!filler.test(x))
  const rest:string[]=[]
  for(const part of parts){
    if(cityLabel.test(part)){
      const city=part.replace(cityLabel,'').trim()
      if(locality.test(city))fields.city=city
    }else if(placeLabel.test(part)||landmarkRelation.test(part)){
      const place=part.replace(placeLabel,'').trim()
      if(place)fields.landmark=place
    }else if(streetLabel.test(part))fields.street=part.replace(streetLabel,'')
    else rest.push(part)
  }
  // A city following an explicit landmark is outside the street line.
  const last=rest.at(-1)
  if(last&&!fields.city&&locality.test(last)&&!streetName.test(last)){
    const followsPlace=fields.landmark&&parts.at(-1)===last
    if(followsPlace||(old.landmark&&!old.city&&rest.length>=2&&!fields.landmark)||(!fields.landmark&&rest.length>=3&&/\d/.test(rest[0])))fields.city=rest.pop()!
  }
  if(rest.length>=2&&!fields.landmark&&/\d/.test(rest[0])&&!streetName.test(rest.at(-1)!)){
    fields.landmark=rest.pop()!
  }
  const line=rest.join(', ')
  if(/^\d+[a-z]?$/i.test(line.replace(numberLabel,'')))fields.house=line.replace(numberLabel,'')
  else if(/\d/.test(line)&&!/[0-9]{7}/.test(line))fields.line1=line
  else if(line&&streetName.test(line))fields.street=line
  else if(line&&locality.test(line)&&!fields.city&&!/\b(?:address|pin|pincode|change|update|wrong|please|need|want|help|my|is|hai|galat)\b|पता|முகவரி/i.test(line)){
    // Only use an unlabelled place name for a missing field. Corrections can use a label.
    if(old.city&&!old.landmark&&!fields.landmark&&!pin)fields.landmark=line
    else if(!old.city)fields.city=line
  }
  return fields
}

export function mergeAddress(old:Payload,parts:Payload){
  const next={...old,...parts}
  if(parts.line1){
    delete next.house;delete next.street
  }else if(parts.house||parts.street){
    delete next.line1
  }
  if(next.house&&next.street){
    next.line1=next.house+' '+next.street
    delete next.house;delete next.street
  }
  return next
}

export function addressPrompt(b:Payload,lang:Lang){
  const need:string[]=[]
  if(!b.line1)need.push(b.house?'street':b.street?'house':'houseStreet')
  if(!b.landmark)need.push('place')
  if(!b.city)need.push('city')
  if(!b.pincode)need.push('postal')
  if(!need.length)return
  const known=[b.line1,b.house,b.street,b.landmark,b.city,b.pincode].filter(Boolean)
  return (known.length?say('received',lang)+' '+known.join(', ')+'. ':'')+
    say('pleaseSend',lang)+' '+need.map(key=>say(key,lang)).join(', ')+'.'
}
