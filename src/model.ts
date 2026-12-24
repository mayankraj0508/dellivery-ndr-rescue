import {understand} from './understand.ts'
export async function verifyFlash(){
  const key=process.env.LLM_API_KEY
  if(!key)throw Error('No model key')
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',{
    headers:{'x-goog-api-key':key},signal:AbortSignal.timeout(10000)
  })
  if(!r.ok)throw Error('Model discovery failed')
  const all:any=await r.json()
  const stable:string[]=all.models.filter((m:any)=>m.supportedGenerationMethods.includes('generateContent'))
    .map((m:any)=>m.name.slice(7)).filter((s:string)=>/^gemini-\d+(?:\.\d+)?-flash(?:-lite)?$/.test(s))
    .sort((a:string,b:string)=>b.localeCompare(a,'en',{numeric:true}))
  for(const model of stable){
    process.env.GEMINI_MODEL=model
    const result=await understand('please pay online')
    if(result?.intent==='prepaid'){console.log('Verified model',model);return model}
  }
  throw Error('No Flash model verified')
}
