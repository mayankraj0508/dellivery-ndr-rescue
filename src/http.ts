import express from 'express'
import {timingSafeEqual} from 'node:crypto'
import {z} from 'zod'
import {Service} from './service.ts'
import {TmsError} from './tms.ts'
import {safe,pauseReason} from './agent.ts'

const text=z.string().trim().min(1).max(500)
const awb=z.string().regex(/^[\w-]{1,90}$/)
const ident=z.string().regex(/^[a-f0-9]{64}$/)
function equal(a:string,b:string){
  return !!b&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
}
export function appFor(s:Service,env:NodeJS.ProcessEnv){
  const app=express()
  app.disable('x-powered-by')
  app.use((_req,res,next)=>{
    res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"})
    next()
  })
  app.use(express.json({limit:'12kb'}))
  app.get('/healthz',async(_,res)=>{await s.db.findOne({},{projection:{_id:1}});res.json({ok:true,storage:/^mongodb(?:\+srv)?:\/\/(?:[^/]*@)?[\w.-]+\.mongodb\.net(?=[:/?]|$)/i.test(env.MONGODB_URI||'')?'atlas':'mongodb'})})
  if(env.ENABLE_EVAL_HOOKS==='true'){
    app.post('/api/eval/conversations',async(req,res)=>{
      const data=z.object({awb,tms_api_key:z.string().regex(/^[\x21-\x7e]{5,300}$/)}).parse(req.body)
      if(data.tms_api_key===env.TMS_API_KEY)return void res.sendStatus(403)
      const c=await s.create(data.awb,data.tms_api_key,true)
      const first=c.events.find(e=>e.by==='agent')
      res.json({conversation_id:c._id,messages:c.muted||!first?[]:[{text:first.text}]})
    })
    app.post('/api/eval/conversations/:id/messages',async(req,res)=>{
      const _id=ident.parse(req.params.id)
      if(!await s.db.countDocuments({_id,eval:true}))return void res.sendStatus(404)
      res.json({messages:await s.turn(_id,text.parse(req.body.text))})
    })
  }
  app.post('/api/events/:token',async(req,res)=>{
    if(!equal(req.params.token,env.WEBHOOK_TOKEN||''))return void res.sendStatus(403)
    const value=req.body.data?.awb??req.body.ndr?.awb??req.body.awb
    if(awb.safeParse(value).success)await s.create(value,env.TMS_API_KEY!,false)
    res.sendStatus(202)
  })
  app.use('/api/ops',(req,res,next)=>{
    if(!equal(req.get('Authorization')||'','Bearer '+env.OPS_TOKEN)||!env.OPS_TOKEN)return void res.sendStatus(401)
    next()
  })
  app.get('/api/ops',async(req,res)=>{
    const state=z.enum(['human','open','confirm','resolved','closed','writing','stopped']).optional().parse(req.query.state)
    const q=z.string().max(80).optional().parse(req.query.q)
    const page=z.coerce.number().int().min(0).max(10000).parse(req.query.page||0)
    const search=q?new RegExp(q.replace(/[.*+?^$()|[\]\\{}]/g,'\\$&'),'i'):undefined
    const rows=await s.db.find({eval:false,...(state?{state}:{}),...(search?{$or:[{'n.awb':search},{'n.brand':search},{'n.reason_code':search}]}:{})},
      {projection:{key:0,draft:0,plan:0}}).sort({updated:-1,_id:1}).skip(page*40).limit(41).toArray()
    res.json({rows:rows.slice(0,40).map(c=>({...c,pause:pauseReason(c),events:undefined})),more:rows.length>40,metrics:await s.metrics()})
  })
  app.get('/api/ops/:id',async(req,res)=>{
    const c=await s.db.findOne({_id:ident.parse(req.params.id),eval:false},{projection:{key:0}})
    if(!c)return void res.sendStatus(404)
    res.json({...c,pause:pauseReason(c)})
  })
  app.post('/api/ops/:id/takeover',async(req,res)=>{
    const _id=ident.parse(req.params.id)
    if(!await s.db.countDocuments({_id,eval:false}))return void res.sendStatus(404)
    const r=await s.takeover(_id)
    res.sendStatus(r.modifiedCount?200:409)
  })
  app.post('/api/ops/:id/reply',async(req,res)=>{
    const body=text.parse(req.body.text)
    if(!safe(body))return void res.sendStatus(422)
    await s.turn(ident.parse(req.params.id),body,true)
    res.sendStatus(200)
  })
  app.post('/api/chat/:id',async(req,res)=>{
    const _id=ident.parse(req.params.id)
    const c=await s.db.findOne({_id,eval:false})
    if(!c)return void res.sendStatus(404)
    if(req.body.text)await s.turn(_id,text.parse(req.body.text))
    const latest=await s.db.findOne({_id})
    res.json({brand:c.n.brand,events:latest!.events.filter(e=>e.by!=='system'),state:latest!.muted?'stopped':latest!.state,canCorrect:latest!.result==='reattempt',
      canReopen:latest!.state==='closed'&&latest!.result==='close_politely'&&!latest!.muted})
  })
  app.use(express.static('dist'))
  app.get(['/', '/chat/:id'],(_,res)=>res.sendFile(process.cwd()+'/web/index.html'))
  const handler:express.ErrorRequestHandler=(err,_req,res,_next)=>{
    const status=err instanceof TmsError?err.status:err instanceof z.ZodError||err instanceof SyntaxError?400:503
    res.status(status).json({error:status===400?'Invalid request':'Unable to complete request'})
  }
  app.use(handler)
  return app
}
