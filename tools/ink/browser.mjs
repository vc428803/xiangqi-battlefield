import {spawn} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
export async function withBrowser(run){
const profile=resolve('.local-ai/ink-browser-'+Date.now())
await mkdir(profile,{recursive:true})
const proc=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-first-run','--disable-extensions','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'})
const pending=new Map(),errors=[]
let endpoint,seq=0
for(let i=0;i<40;i++){try{const [port,path]=(await readFile(resolve(profile,'DevToolsActivePort'),'utf8')).trim().split(/\r?\n/);endpoint='ws://127.0.0.1:'+port+path;break}catch{await wait(250)}}
if(!endpoint)throw Error('Chrome debug endpoint unavailable')
const ws=new WebSocket(endpoint)
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j})
ws.onmessage=({data})=>{
 const msg=JSON.parse(data)
 if(msg.id){const slot=pending.get(msg.id);pending.delete(msg.id);if(msg.error)slot.reject(Error(msg.error.message));else slot.resolve(msg.result)}
 if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description??'Runtime error')
 if(msg.method==='Runtime.consoleAPICalled' && msg.params.type==='error')errors.push(msg.params.args.map(a=>a.value??a.description).join(' '))
}
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{
 const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,sessionId}))
})}
const watchdog=setTimeout(()=>proc.kill(),900000)
try{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'})
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
 console.log('Connected to isolated preview browser');const cmd=(m,p)=>send(m,p,sessionId)
 await cmd('Runtime.enable');await cmd('Page.enable')
 await cmd('Emulation.setDeviceMetricsOverride',{width:1200,height:800,deviceScaleFactor:1,mobile:false})
 await run({cmd,send,errors,wait})
}finally{clearTimeout(watchdog);if(proc.exitCode===null)await send('Browser.close').catch(()=>{})}

}
