import type {Chat} from './agent.ts'
import {maskedQuestion} from './copy.ts'
import {dates,redact} from './understand.ts'
import type {Context} from './nlu.ts'

export function contextFor(c:Chat,day:string):Context{
  const recent=c.events.filter(e=>e.by==='agent'||e.by==='customer').slice(-6)
    .map(e=>({role:e.by,text:e.by==='customer'?redact(e.text):maskedQuestion(e.text)}))
  const collected:Record<string,string>={}
  for(const key of ['house','street','line1','city','pincode','landmark','date','slot','mode']){
    const value=c.draft[key]
    if(!value)continue
    collected[key]=key==='date'&&/^\d{4}-\d\d-\d\d$/.test(value)||key==='slot'&&['morning','afternoon','evening'].includes(value)||key==='mode'&&value==='prepaid'?value:'[present]'
  }
  return {state:c.pause||c.state,pendingAction:c.action||'none',language:c.lang,
    reason:/^[A-Z_]{1,45}$/.test(c.n.reason_code)?c.n.reason_code:'other',
    lastQuestion:recent.findLast(e=>e.role==='agent')?.text||'',today:day,
    offeredDates:dates(day).filter(date=>!c.offeredDates?.length||c.offeredDates.includes(date))
      .map(date=>({date,weekday:new Date(date).toLocaleDateString('en-GB',{weekday:'long',timeZone:'UTC'})})),
    collected,recent}
}
