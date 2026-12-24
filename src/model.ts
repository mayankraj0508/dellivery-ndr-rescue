import {understand} from './understand.ts'
export async function verifyFlash(){
  const key=process.env.LLM_API_KEY
  if(!key)throw Error('No model key')
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',{
    headers:{'x-goog-api-key':key},signal:AbortSignal.timeout(10000)
  })
  if(!r.ok){
    const data:any=await r.json().catch(()=>({}))
    const reason=String(data.error?.details?.[0]?.reason||'')
    console.warn('Model catalog HTTP',r.status,/^[A-Z_]{1,45}$/.test(reason)?reason:'')
  }
  const all:any=r.ok?await r.json():{models:[]}
  const stable:string[]=all.models.filter((m:any)=>m.supportedGenerationMethods?.includes('generateContent'))
    .map((m:any)=>m.name.slice(7)).filter((s:string)=>/^gemini-\d+(?:\.\d+)?-flash(?:-lite)?$/.test(s))
    .sort((a:string,b:string)=>b.localeCompare(a,'en',{numeric:true}))
  if(!stable.length)stable.push('gemini-2.5-flash-lite','gemini-2.5-flash')
  console.log('Flash candidates',stable.join(', '))
  const choices=['gemini-2.5-flash-lite','gemini-3.1-flash-lite',...stable].filter(m=>stable.includes(m))
  for(const model of new Set(choices)){
    process.env.GEMINI_MODEL=model
    const result=await understand('please pay online',8000)
    if(result?.intent==='prepaid'){console.log('Verified model',model);return model}
  }
  delete process.env.GEMINI_MODEL
  throw Error('No Flash model verified')
}
