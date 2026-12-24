import {Tms} from '../src/tms.ts'
export async function inspect(key:string,pins:string[]){
 const api=new Tms(key)
 const feed=await api.request('ndr?status=open&page=1&per_page=50')
 let yes=0
 for(const p of new Set<string>([...pins,...feed.data.map((x:any)=>x.address.pincode)])){
   if(!/^\d{6}$/.test(p))continue
   const {pincode,valid,serviceable}=await api.request('pincodes/'+p)
   const app=await api.serves(p)
   console.log('Coverage check',JSON.stringify({pincode,valid,serviceable,app}))
   if(app&&++yes>=3)break
 }
}
