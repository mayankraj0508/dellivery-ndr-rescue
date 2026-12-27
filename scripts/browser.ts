import {chromium} from 'playwright-core'
import {MongoClient} from 'mongodb'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import type {Chat} from '../src/agent.ts'
import {Service} from '../src/service.ts'
import {appFor} from '../src/http.ts'

const db=await new MongoClient('mongodb://127.0.0.1:27017').connect()
const tmp=db.db('browser_'+randomUUID())
const service=new Service(tmp.collection<Chat>('desk'),randomUUID())
const n={awb:'fixture',ndr_id:'browser',brand:'Test store',customer:{preferred_language:'en'},reason_code:'COD_NOT_READY',address:{city:'Test'},attempted_at:new Date().toISOString(),attempt_no:1}
const chat=await service.ingest(n,randomUUID())
const token=randomUUID()
const server=appFor(service,{OPS_TOKEN:token}).listen(0)
const url='http://localhost:'+(server.address() as any).port
const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'})
try{
  const desk=await browser.newPage()
  const errors:string[]=[]
  desk.on('pageerror',e=>errors.push(e.name))
  await desk.goto(url)
  await desk.getByLabel('Access token').fill(token)
  await desk.getByRole('button',{name:/Sign in/}).click()
  await desk.getByRole('button',{name:'Take over'}).waitFor()
  await service.reminders(chat.last+1800000)
  await service.reminders(chat.last+3600000)
  await desk.locator('.row').getByText('No response').waitFor()
  await desk.getByText('Web chats created').waitFor()
  await desk.getByText('Payment pending').waitFor()
  await desk.getByText('From chat creation').waitFor()
  await desk.getByText('From first customer reply').waitFor()
  await desk.getByText('0 of 0 chats with replies').waitFor()
  await desk.setViewportSize({width:375,height:780})
  assert(await desk.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await desk.setViewportSize({width:1280,height:720})
  await desk.getByLabel('Search').fill('fixture')
  await desk.locator('.row').click()
  const phone=await browser.newPage({viewport:{width:375,height:780}})
  phone.on('pageerror',e=>errors.push(e.name))
  await phone.goto(url+'/chat/'+chat._id)
  await phone.getByText(/Cash wasn/).waitFor()
  await phone.getByLabel('Message',{exact:true}).fill('pay online')
  await phone.getByRole('button',{name:/Send/}).click()
  await phone.getByText(/Confirm this/).waitFor()
  assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await desk.getByRole('button',{name:'Take over'}).click()
  await desk.locator('.row').getByText('Desk took over').waitFor()
  await desk.getByText('0 of 1 chats with replies').waitFor()
  await desk.getByLabel('Message',{exact:true}).fill('I will check this.')
  await desk.getByRole('button',{name:/Send/}).click()
  await phone.getByText('I will check this.',{exact:false}).waitFor()
  const closed=await service.ingest({...n,ndr_id:randomUUID()},randomUUID())
  await phone.goto(url+'/chat/'+closed._id)
  await phone.getByLabel('Message',{exact:true}).fill('idiot')
  await phone.getByRole('button',{name:/Send/}).click()
  await phone.getByText(/end the chat/).waitFor()
  await phone.getByRole('button',{name:'STOP'}).waitFor()
  await phone.getByPlaceholder(/New delivery request/).fill('please deliver again')
  await phone.getByRole('button',{name:/Send/}).click()
  await phone.getByText(/Choose a date/).waitFor()
  assert.equal((await service.db.findOne({_id:closed._id}))?.state,'open')
  assert.deepEqual(errors,[])
  console.log('Staff login, search, mobile proposal, takeover and human reply passed')
}finally{
  await browser.close();server.close();await tmp.dropDatabase();await db.close()
}
