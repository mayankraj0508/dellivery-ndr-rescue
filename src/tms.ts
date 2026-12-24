import {createHash} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {z} from 'zod'

export const ndr=z.object({
  awb:z.string().regex(/^[A-Za-z0-9_-]+$/), ndr_id:z.string(), reason_code:z.string(),
  brand:z.string(), attempt_no:z.number(), attempted_at:z.string(),
  customer:z.object({preferred_language:z.string().nullish()}),
  address:z.object({city:z.string()})
})
export type Ndr=z.infer<typeof ndr>
export type Action='reattempt'|'address'|'payment-mode'|'rto'|'opt-out'
export type Payload=Record<string,string>
export type Intent={action:Action,body:Payload,id:string}
export const hash=(...parts:unknown[])=>createHash('sha256').update(JSON.stringify(parts)).digest('hex')
export function intent(n:Ndr,action:Action,body:Payload):Intent{
  return {action,body,id:hash(n.awb,n.ndr_id,n.attempt_no,action,Object.entries(body).sort())}
}
export class TmsError extends Error{
  constructor(public status:number){super('TMS '+status)}
}
class Budget{
  times:number[]=[]
  blocked=0
  async take(background:boolean){
    for(;;){
      const now=Date.now()
      this.times=this.times.filter(t=>now-t<60000)
      const wait=Math.max(this.blocked-now,this.times.length>=(background?20:30)?this.times[0]+60001-now:0)
      if(wait<=0){this.times.push(now);return}
      await sleep(wait)
    }
  }
}
const quotas=new Map<string,Budget>()
const events:Record<Action,string>={
  reattempt:'REATTEMPT_SCHEDULED',address:'ADDRESS_UPDATED',
  'payment-mode':'PAYMENT_LINK_SENT',rto:'RTO_CONFIRMED','opt-out':'CUSTOMER_OPTED_OUT'
}
export function settled(s:any,i:Intent,timeline=false):boolean{
  if(!s || (timeline&&!s.timeline?.some((e:any)=>e.event===events[i.action])))return false
  switch(i.action){
    case 'reattempt':return s.next_attempt?.date===i.body.date && s.next_attempt?.slot===i.body.slot
    case 'address':return Object.entries(i.body).every(([k,v])=>s.address?.[k]===v)
    case 'payment-mode':return ['PREPAID_PENDING','PREPAID'].includes(s.payment_mode)
    case 'rto':return s.status==='RTO_CONFIRMED'
    case 'opt-out':return s.opted_out===true
  }
}
const origin='https://d2fx6o52qv8n2b.cloudfront.net/v1/'
export class Tms{
  private budget:Budget
  constructor(private key:string,private send:typeof fetch=fetch){
    const id=hash(key)
    if(!quotas.has(id))quotas.set(id,new Budget())
    this.budget=quotas.get(id)!
  }
  async request(path:string,body?:unknown,id?:string,bg=false,allowed=async()=>true):Promise<any>{
    for(let a=0;a<5;a++){
      await this.budget.take(bg)
      if(!await allowed())throw new TmsError(409)
      try{
        const r=await this.send(origin+path,{
          headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json',...(id?{'Idempotency-Key':id}:{})},
          method:body?'POST':'GET',body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(6500)
        })
        if(r.ok)return await r.json()
        if(r.status===429){
          const h=r.headers.get('retry-after')||'2'
          const ms=Number.isFinite(+h)?+h*1000:Date.parse(h)-Date.now()
          this.budget.blocked=Math.max(this.budget.blocked,Date.now()+Math.max(50,ms||100)+Math.random()*150)
          continue
        }
        throw new TmsError(r.status)
      }catch(e){
        if(e instanceof TmsError && e.status<500)throw e
        if(body)throw new TmsError(503) // mutations must pass reconciliation first
        await sleep(200*2**a+Math.random()*100)
      }
    }
    throw new TmsError(503)
  }
  async find(awb:string){
    const r=await this.request('ndr?awb='+encodeURIComponent(awb))
    const row=r.data.find((x:any)=>x.awb===awb&&x.status==='open')
    if(!row)throw new TmsError(404)
    return ndr.parse(row)
  }
  async *pages(){
    let page:number|null=1
    while(page!==null){
      const result:any=await this.request('ndr?status=open&per_page=50&page='+page,undefined,undefined,true)
      for(const item of result.data)yield ndr.parse(item)
      page=z.number().int().gt(page).nullable().parse(result.next_page)
    }
  }
  async serves(pin:string){
    return (await this.lookupPin(pin)).serviceable
  }
  async lookupPin(pin:string):Promise<{serviceable:boolean,city?:string}>{
    if(!/^[1-9]\d{5}$/.test(pin))return {serviceable:false}
    const result=await this.request('pincodes/'+pin)
    if(typeof result?.serviceable!=='boolean'||(result.pincode!==undefined&&result.pincode!==pin)||result.error)throw new TmsError(502)
    const city=typeof result.city==='string'?result.city.trim():undefined
    return {serviceable:result.serviceable,city:city||undefined}
  }
  async write(awb:string,i:Intent,restart:boolean,allowed:()=>Promise<boolean>,audit:(s:string)=>void){
    const path='shipments/'+encodeURIComponent(awb)
    for(let n=0;n<=3;n++){
      if(restart||n>0){
        const s=await this.request(path)
        if(!Array.isArray(s.timeline))throw new TmsError(502)
        audit('Timeline • '+s.timeline.map((x:any)=>x.event).join(' → '))
        if(settled(s,i,true))return
        if(n===3||s.timeline.some((x:any)=>x.event===events[i.action])||
           (i.action!=='opt-out' && (s.opted_out||s.status!=='NDR')))break
        await sleep(200*2**n+Math.random()*200)
      }
      try{
        const r=await this.request(path+'/'+i.action,i.body,i.id,false,allowed)
        if(r.awb===awb&&settled(r,i)){audit('TMS • '+events[i.action]);return}
      }catch(e){
        if(e instanceof TmsError&&e.status<500)throw e
      }
      audit('Uncertain response • checking shipment')
    }
    throw new TmsError(503)
  }
}
