import {start,receive} from '../src/agent.ts'
import {langs} from '../src/understand.ts'
import {randomUUID} from 'node:crypto'

// One independent conversation per example. Each row is English, Hinglish, Hindi, Tamil.
export const matrix=[
 ['keep','Please do not cancel my shipment','mera order cancel nahi karna','मेरा ऑर्डर रद्द मत कीजिए','என் ஆர்டரை ரத்து செய்யாதீர்கள்'],
 ['keep',"Don't send the package back",'wapas mat bhejna please','पार्सल वापस मत भेजिए','பார்சலை திருப்பி அனுப்பாதீங்க'],
 ['keep','I do not want to return the parcel','return nahi chahiye mujhe','इसे वापस नहीं करना है','திருப்பி அனுப்ப வேண்டாம்'],
 ['cod','Let me pay in cash on arrival','cash mein dunga delivery pe','डिलीवरी पर नकद दूँगा','பொருள் வரும்போது பணமாக தருகிறேன்'],
 ['cod','No payment link for me','online nahi pay karna hai','ऑनलाइन भुगतान नहीं करना है','ஆன்லைனில் செலுத்த விருப்பம் இல்லை'],
 ['cod',"I don't want to use UPI",'UPI se nahi karna','पेमेंट लिंक मत भेजो','கட்டண லிங்க் அனுப்ப வேண்டாம்'],
 ['same','Please keep my existing address','purana pata hi rakho','पुराना पता ही रखिए','பழைய முகவரியே இருக்கட்டும்'],
 ['same',"Don't change the delivery address",'pata badalna nahi hai','पता बदलना नहीं है','முகவரியை மாற்ற வேண்டாம்'],
 ['stop','Please stop texting this number','ab sms bhejna band karo','मुझे फोन मत कीजिए','எனக்கு இனி அழைக்க வேண்டாம்'],
 ['stop','Do not call me anymore','ab se mujhe call mat karna','संदेश भेजना बंद कीजिए','இனி எனக்கு குறுஞ்செய்தி அனுப்பாதீர்கள்'],
 ['morning','Morning instead of evening please','shaam nahi subah theek hai','शाम नहीं सुबह चाहिए','மாலை வேண்டாம் காலை வேண்டும்'],
 ['evening','Not morning, evening please','subah nahi shaam better hai','सुबह नहीं शाम को आओ','காலை இல்லை மாலையில் வரவும்']
] as const
export async function score(){
 let hits=0
 for(const [goal,...texts] of matrix)for(const [i,text] of texts.entries()){
   const c=start({awb:randomUUID(),ndr_id:randomUUID(),brand:'Test',reason_code:'CUSTOMER_NOT_REACHABLE',customer:{preferred_language:langs[i]},address:{city:'Test'},attempted_at:'2026-12-26',attempt_no:1},'','',true)
   const turn=(s:string)=>receive(c,s,{serves:async()=>true},'2026-12-26',async()=>undefined)
   if(goal==='cod')await turn('pay online')
   if(goal==='same')await turn('change my address')
   if(goal==='keep')await turn('return it')
   c.lang=langs[i]
   await turn(text)
   const pass=goal==='stop'?c.muted&&c.plan?.action==='opt-out':
     !c.plan&&!c.muted&&c.state==='open'&&c.action==='reattempt'&&
     (goal==='morning'||goal==='evening'?c.draft.slot===goal:!c.draft.slot)
   if(pass)hits++
   else console.log('Miss',goal,langs[i],c.state,c.action,c.draft.slot)
 }
 console.log('Routing and slot',hits,'/',matrix.length*4)
 return hits
}
if(process.argv[1]?.endsWith('/negation.ts'))await score()
