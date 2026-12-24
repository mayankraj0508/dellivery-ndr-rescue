import {Tms,hash,ndr} from '../src/tms.ts'
import type {Service} from '../src/service.ts'

// One batch per operator-provided run ID. Reuse idempotency keys on retries.
export async function seed(service:Service,key:string,run:string){
 const api=new Tms(key)
 const reasons=['ADDRESS_ISSUE','CUSTOMER_NOT_REACHABLE','COD_NOT_READY','CUSTOMER_REFUSED','FUTURE_DELIVERY_REQUESTED']
 for(let i=0;i<8;i++){
   const reason_code=reasons[i%reasons.length]
   const language=['en','hinglish','hi','ta'][i%4]
   try{
     const row=await api.request('sandbox/ndr',{language,reason_code,customer_name:'Test'},hash(run,i))
     const n=ndr.parse(row)
     const c=await service.ingest(n,key)
     console.log('Manual batch',i,c.n.awb,c.n.reason_code,c.state)
   }catch{console.warn('Manual batch failed',i)}
 }
}
