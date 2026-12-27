import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes} from 'node:crypto'
import type {Collection} from 'mongodb'
import {Tms,hash,type Ndr} from './tms.ts'
import {start,receive,event,success,handoff,tick,type Chat} from './agent.ts'
import {stop} from './understand.ts'

function medianDuration(times:number[],unitMs:number){
  if(!times.length)return null
  times.sort((a,b)=>a-b)
  const mid=Math.floor(times.length/2)
  return Math.round((times[mid]+times[Math.floor((times.length-1)/2)])/(2*unitMs))
}

export class Service{
  private locks=new Map<string,Promise<unknown>>()
  private paused=new Set<string>()
  private master:Buffer
  constructor(public db:Collection<Chat>,secret:string,private client=(key:string)=>new Tms(key)){
    this.master=createHash('sha256').update(secret).digest()
  }
  private seal(key:string){
    const iv=randomBytes(12),aes=createCipheriv('aes-256-gcm',this.master,iv)
    return Buffer.concat([iv,aes.update(key,'utf8'),aes.final(),aes.getAuthTag()]).toString('base64')
  }
  private open(value:string){
    const b=Buffer.from(value,'base64'),aes=createDecipheriv('aes-256-gcm',this.master,b.subarray(0,12))
    aes.setAuthTag(b.subarray(-16))
    return Buffer.concat([aes.update(b.subarray(12,-16)),aes.final()]).toString()
  }
  id(key:string){return createHmac('sha256',this.master).update(key).digest('hex')}
  async tenant(){
    const c=await this.db.findOne({eval:false},{projection:{key:1}})
    if(c)return this.open(c.key)
    const result=await new Tms('').request('sandbox/tenants',{})
    if(!result.api_key)throw Error('tenant provisioning failed')
    return result.api_key as string
  }
  async init(){
    await this.db.createIndex({eval:1,updated:-1})
    await this.db.createIndex({state:1,last:1})
    for await(const c of this.db.find({state:'writing'}))await this.turn(c._id)
  }
  async ingest(n:Ndr,key:string,isEval=false){
    const c=start(n,this.id(key),this.seal(key),isEval)
    await this.db.updateOne({_id:c._id},{$setOnInsert:c},{upsert:true})
    return (await this.db.findOne({_id:c._id}))!
  }
  async create(awb:string,key:string,evalMode:boolean){
    const existing=await this.db.findOne({'n.awb':awb,eval:evalMode},{sort:{created:-1}})
    if(existing&&this.open(existing.key)===key&&evalMode)return existing
    return this.ingest(await this.client(key).find(awb),key,evalMode)
  }
  private async serial<T>(id:string,fn:()=>Promise<T>):Promise<T>{
    const next=(this.locks.get(id)||Promise.resolve()).catch(()=>{}).then(fn)
    this.locks.set(id,next)
    try{return await next}finally{if(this.locks.get(id)===next)this.locks.delete(id)}
  }
  private async save(c:Chat){
    const rev=c.rev++
    return (await this.db.replaceOne({_id:c._id,rev},c)).matchedCount===1
  }
  async takeover(id:string){
    this.paused.add(id)
    try{
      return await this.db.updateOne({_id:id,muted:{$ne:true},state:{$nin:['closed','resolved','stopped']}},
        {$inc:{rev:1},$set:{state:'human',pause:'desk',updated:Date.now()},$push:{events:{at:Date.now(),by:'system',text:'Desk took over'}}})
    }finally{this.paused.delete(id)}
  }
  async turn(id:string,text?:string,desk=false){
    return this.serial(id,async()=>{
      const c=await this.db.findOne({_id:id})
      if(!c)throw Error('missing')
      const offset=c.events.length
      if(desk&&text){
        if(c.state!=='human'||c.muted)return []
        c.pause='desk';event(c,'desk',text);await this.save(c);return []
      }
      const tms=this.client(this.open(c.key))
      const active=async()=>!this.paused.has(id)&&!!await this.db.countDocuments({_id:id,rev:c.rev,state:'writing'})
      const restart=c.state==='writing'&&!(text&&stop(text)&&!c.muted)
      if(!restart&&text){
        if(c.muted)return []
        try{await receive(c,text,tms)}catch{handoff(c)}
        if(!await this.save(c)){
          // A competing takeover won. Retain the incoming customer turn, discard draft replies.
          if(stop(text)){
            const latest=await this.db.findOne({_id:id})
            if(latest&&!latest.muted){await receive(latest,text,tms);await this.save(latest);Object.assign(c,latest)}
          }else{
            await this.db.updateOne({_id:id,state:'human'},{$push:{events:{at:Date.now(),by:'customer',text}}})
            return []
          }
        }
      }
      if(c.state==='writing'){
        const log=(s:string)=>event(c,'system',s)
        try{
          await tms.write(c.n.awb,c.plan!,restart,active,log)
          success(c)
        }catch{
          log('Write not confirmed • check TMS before any further action')
          handoff(c)
        }
        if(!await this.save(c)){
          await this.db.updateOne({_id:id},{$push:{events:{at:Date.now(),by:'system',text:'In-flight '+c.action+' • '+(c.state as string)}}})
          return []
        }
      }
      if(this.paused.has(id))return []
      return c.events.slice(offset).filter(e=>e.by==='agent').map(({text})=>({text}))
    })
  }
  async reminders(now=Date.now()){
    for await(const c of this.db.find({state:{$in:['open','confirm']},last:{$lte:now-1800000}})){
      if(tick(c,now))await this.save(c)
    }
  }
  async sync(key:string){
    // One bulk upsert per 50 events keeps a remote database round trip
    // off the critical path for each shipment. Existing chats never change.
    const tenant=this.id(key)
    let batch:Chat[]=[]
    const flush=async()=>{
      if(!batch.length)return
      const rows=batch
      batch=[]
      await this.db.bulkWrite(rows.map(chat=>({
        updateOne:{filter:{_id:chat._id},update:{$setOnInsert:chat},upsert:true}
      })),{ordered:false})
    }
    try{
      for await(const n of this.client(key).pages()){
        batch.push(start(n,tenant,this.seal(key),false))
        if(batch.length===50)await flush()
      }
    }finally{
      await flush()
    }
  }
  async metrics(){
    // Project only event roles and timestamps, never the customer's message text.
    const chats=await this.db.find({eval:false},{projection:{
      state:1,created:1,closed:1,result:1,'n.attempted_at':1,'events.by':1,'events.at':1
    }}).toArray()
    const rows=chats.map(c=>({...c,firstReply:c.events?.find(e=>e.by==='customer')}))
    const completed=rows.filter(x=>x.state==='resolved')
    const resolved=completed.filter(x=>x.result!=='payment-mode')
    const saved=resolved.filter(x=>['reattempt','address'].includes(x.result!))
    const replied=rows.filter(x=>x.firstReply).length
    const repliedRescued=saved.filter(x=>x.firstReply).length
    const replyTimes=resolved.flatMap(({firstReply,closed})=>
      firstReply&&closed!=null&&closed>=firstReply.at?[closed-firstReply.at]:[])
    return {paymentPending:completed.length-resolved.length,contacted:rows.length,resolved:resolved.length,rescued:saved.length,
      rescuePct:Number((100*saved.length/Math.max(1,rows.length)).toFixed(2)),
      medianMin:medianDuration(resolved.map(c=>c.closed!-c.created),60000),
      replied,repliedRescued,replyRescuePct:replied?Number((100*repliedRescued/replied).toFixed(2)):null,
      firstReplyMedianSec:medianDuration(replyTimes,1000),
      within30:rows.filter(x=>x.created-Date.parse(x.n.attempted_at)<=1800000).length}
  }
}
