import React,{useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import type {Chat,Event} from '../src/agent.ts'
import type {Service} from '../src/service.ts'
import './index.css'
const id=location.pathname.split('/chat/')[1]
const fmt=(ms:number)=>new Date(ms).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})
const label=(s:string)=>s.toLowerCase().replaceAll('_',' ')
function status(c:Chat){
  if(c.state==='human')return c.pause==='timeout'?'No response':c.pause==='desk'?'Desk took over':'Desk review'
  if(c.state==='resolved'&&c.result==='payment-mode')return 'Payment pending'
  return c.state
}
async function api(path:string,token='',body?:object){
  const res=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)})
  if(!res.ok)throw Error(res.status===401?'Check your access token.':res.status===422?'Message blocked by policy.':'Request failed. Please retry.')
  return res.headers.get('content-type')?.includes('json')?res.json():{}
}
function Logo(){return <div className="logo"><b>↗</b> Dellivery <span>/ Rescue desk</span></div>}
function Thread({events,customer=false}:{events:Event[],customer?:boolean}){
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{ref.current?.scrollTo(0,ref.current.scrollHeight)},[events.length])
  return <div className="thread" ref={ref}>{events.map((e,i)=>e.by==='system'?<small key={i}>{fmt(e.at)} · {e.text}</small>:
    <article key={i} className={(e.by==='customer')===customer?'mine':''}><b>{e.by}</b>{e.text}<time>{fmt(e.at)}</time></article>)}</div>
}
function Composer({send,canReopen}:{canReopen?:boolean,send:(text:string)=>Promise<void>}){
  const [busy,set]=useState(false),[error,fail]=useState('')
  return <form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;const text=String(new FormData(f).get('text')).trim()
    if(!text||busy)return
    set(true);fail('')
    try{await send(text);f.reset()}catch(e:any){fail(e.message)}finally{set(false)}
  }}><input autoComplete="off" required maxLength={500} name="text" placeholder={canReopen?"New delivery request…":"Write a message…"} aria-label="Message"/><button disabled={busy}>{busy?'…':'Send ↗'}</button>
    {canReopen&&<button type="button" disabled={busy} onClick={()=>send('STOP').catch(e=>fail(e.message))}>STOP</button>}
    {error&&<em>{error}</em>}</form>
}
function Customer(){
  const [data,put]=useState<any>(),[err,fail]=useState('')
  async function load(text?:string){const result=await api('chat/'+id,'',{text});put(result);fail('')}
  useEffect(()=>{const run=()=>load().catch(e=>fail(e.message));run();const t=setInterval(run,4000);return()=>clearInterval(t)},[])
  return <main className="phone"><header><div className="logo"><b>↗</b>{data?.brand||'Dellivery'}</div>Delivery support</header>
    {err&&<em>{err}</em>}<Thread customer events={data?.events||[]}/>{data&&data.state!=='stopped'&&(data.state!=='closed'||data.canReopen)&&(data.state!=='resolved'||data.canCorrect)?
      <Composer send={load} canReopen={data.canReopen}/>:<footer>{data?'Chat closed':'Connecting…'}
      {data&&data.state!=='stopped'&&<button onClick={()=>load('STOP').catch(e=>fail(e.message))}>STOP</button>}</footer>}</main>
}
function replyDuration(seconds:number|null|undefined){
  if(seconds==null)return '—'
  if(seconds<60)return seconds+' s'
  return Math.floor(seconds/60)+' min'+(seconds%60?' '+seconds%60+' s':'')
}
function Metrics({m}:{m?:Awaited<ReturnType<Service['metrics']>>}){
  return <section className="metrics" aria-label="All web chat metrics">
    <div>Web chats created<strong>{m?.contacted??'—'}</strong></div>
    <div>Payment pending<strong>{m?.paymentPending??'—'}</strong></div>
    <div>Resolved<strong>{m?.resolved??'—'}</strong></div>
    <div>Rescue actions<strong>{m?m.rescuePct+'%':'—'}</strong>
      {m&&<span>{m.rescued} of {m.contacted} web chats</span>}</div>
    <div>Rescued after reply<strong>{m?.replyRescuePct==null?'—':m.replyRescuePct+'%'}</strong>
      {m&&<span>{m.repliedRescued} of {m.replied} chats with replies</span>}</div>
    <div>Median resolution<strong>{m?.medianMin==null?'—':m.medianMin+' min'}</strong>
      <span>From chat creation</span></div>
    <div>Median resolution<strong>{replyDuration(m?.firstReplyMedianSec)}</strong>
      <span>From first customer reply</span></div>
    <p>Each chat counts once. Rescues are confirmed redeliveries or address changes. Pending payments are excluded from resolutions.</p>
  </section>
}
function Desk(){
  const [token,auth]=useState(sessionStorage.getItem('desk')||''),[error,fail]=useState('')
  const [q,search]=useState(''),[state,filter]=useState(''),[page,go]=useState(0)
  const [data,put]=useState<any>(),[selected,pick]=useState(''),[chat,show]=useState<Chat>()
  const [version,update]=useState(0)
  useEffect(()=>{
    if(!token)return
    let active=true
    async function reload(){
      try{
        const list=await api('ops?'+new URLSearchParams({q,page:String(page),...(state?{state}:{})}),token)
        const key=selected||list.rows[0]?._id
        const current=key?await api('ops/'+key,token):undefined
        if(active){put(list);show(current);fail('');sessionStorage.setItem('desk',token)}
      }catch(e:any){if(active){fail(e.message);if(e.message.includes('token'))auth('')}}
    }
    reload();const t=setInterval(reload,5000);return()=>{active=false;clearInterval(t)}
  },[token,q,state,page,selected,version])
  return <><header><Logo/>{token&&<button className="quiet" onClick={()=>{sessionStorage.clear();location.reload()}}>Sign out</button>}</header>
    {error&&<em>{error}</em>}{!token?<main className="login"><h1>Rescue desk</h1><p>Sign in to manage failed deliveries.</p><form onSubmit={e=>{e.preventDefault();auth(String(new FormData(e.currentTarget).get('token')))}}><input aria-label="Access token" placeholder="Access token" type="password" name="token" required/><button>Sign in →</button></form></main>:
    <main><div className="heading"><h1>Delivery exceptions</h1><span>● Live · IST</span></div>
    <Metrics m={data?.metrics}/>
    <div className="workspace"><aside><form onSubmit={e=>e.preventDefault()}><input placeholder="Search AWB, reason, brand" aria-label="Search" value={q} onChange={e=>{search(e.target.value);go(0);pick('')}}/>
      <select aria-label="State" onChange={e=>{filter(e.target.value);go(0);pick('')}}><option value="">All states</option>{['open','confirm','writing','human','resolved','closed','stopped'].map(v=><option key={v}>{v}</option>)}</select></form>
      <div className="list">{data?.rows.map((r:Chat)=><button key={r._id} className={'row '+(chat?._id===r._id?'selected':'')} onClick={()=>pick(r._id)}>
      <time>{fmt(r.updated)}</time><b>{r.n.brand}</b> · {r.lang}<p>{r.n.awb}</p><span className={'tag '+r.state}>{status(r)}</span>{label(r.n.reason_code)}</button>)}{data&&!data.rows.length&&<p>No matching shipments</p>}</div>
      <footer><button disabled={!page} onClick={()=>{go(page-1);pick('')}}>←</button>Page {page+1}<button disabled={!data?.more} onClick={()=>{go(page+1);pick('')}}>→</button></footer></aside>
      {chat?<div className="detail"><footer><div><b>{chat.n.awb}</b><p>{chat.n.brand} · Attempt {chat.n.attempt_no} · {status(chat)}</p></div><a href={'/chat/'+chat._id} target="_blank" rel="noreferrer">Open chat ↗</a>
      {(['open','confirm','writing'].includes(chat.state)||chat.pause==='timeout')&&<button onClick={()=>api('ops/'+chat._id+'/takeover',token,{}).then(()=>update(version+1)).catch(e=>fail(e.message))}>Take over</button>}</footer>
      <Thread key={chat._id} events={chat.events}/>{chat.state==='human'&&!chat.muted&&<Composer key={'reply'+chat._id} send={async text=>{await api('ops/'+chat._id+'/reply',token,{text});update(version+1)}}/>}</div>:<footer>Select a shipment to see its timeline.</footer>}</div></main>}</>
}
createRoot(document.getElementById('root')!).render(id?<Customer/>:<Desk/>)
