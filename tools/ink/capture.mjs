import {spawn} from 'node:child_process'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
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
 const output='docs/ink',results={},errorsByCase={}
 const ev=async expression=>(await cmd('Runtime.evaluate',{expression,returnByValue:true})).result.value
 await cmd('Network.enable');await cmd('Network.setCacheDisabled',{cacheDisabled:true})
 const browser=(await send('Browser.getVersion')).product,renderer=(await send('SystemInfo.getInfo')).gpu.auxAttributes.glRenderer
 async function until(expression,limit=120000){
   const end=Date.now()+limit
   do{if(await ev(expression))return;await wait(180)}while(Date.now()<end)
   throw Error(expression+' timed out '+JSON.stringify(errors))
 }
 async function take(key){
   const {data}=await cmd('Page.captureScreenshot',{format:'jpeg',quality:94})
   await writeFile(output+'/'+key+'.jpg',Buffer.from(data,'base64'))
 }
 async function sample(motion){
   await ev("document.documentElement.dataset.motion='"+motion+"'; document.documentElement.dataset.measure='start'")
   if(motion!=='still')await ev("window.dispatchEvent(new Event('"+(motion==='rotate'?'trial-orbit':'trial-round')+"'))")
   await until("document.documentElement.dataset.measure==='done'")
   const measured=JSON.parse(await ev('document.documentElement.dataset.result'))
   if(motion==='rotate')await ev("window.dispatchEvent(new Event('trial-orbit'))")
   if(motion==='combat')measured.orders=JSON.parse(await ev('document.documentElement.dataset.orders'))
   return measured
 }
 await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`window.inkStorage=[];const original=WebGL2RenderingContext.prototype.texStorage2D;
 WebGL2RenderingContext.prototype.texStorage2D=function(target,levels,format,w,h){
 if(w===800&&h===1280){levels=Math.trunc(levels);let texels=0;for(let i=0;i<levels;i++)texels+=Math.max(1,w>>i)*Math.max(1,h>>i);window.inkStorage.push({format,levels,w,h,bytes:texels*4})}
 return original.call(this,target,levels,format,w,h)}`})
 async function click(x,y){
   await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1})
   await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});await wait(150)
 }
 const pilot=process.argv.includes('--pilot')
 const cases=process.argv.includes('--depth-only')?[]:pilot?[['full','C','red',4],['board','C','red',4]]:[
   ...['A','B','C'].flatMap(m=>[['full',m],['face',m],['board',m]]),
   ['full','C','black'],['board','C','red',4],['board','C','red',8,true]]
 for(const [view,mode,side='red',angles=8,stress=false] of cases){
   const key=[view,mode,side,angles,stress?'stress':'normal'].join('-')
   const q=new URLSearchParams({view,mode,side,angles,stress:stress?'32':'2'})
   errors.length=0
   await cmd('Page.navigate',{url:'http://127.0.0.1:5173/fixtures/spirit-master.html?'+q})
   await until("location.search==='?"+q+"' && document.documentElement.dataset.ready==='yes'"+(mode==='C'?" && +document.documentElement.dataset.painted>0":""))
   if(view==='board')await until("Number(document.documentElement.dataset.loadedAt)>0")
   await wait(1700);await take(key)
   if(view==='board'){
     const rec=results[key]={readyMs:await ev('Number(document.documentElement.dataset.loadedAt)'),atlasAllocations:await ev('window.inkStorage'),still:await sample('still'),rotate:await sample('rotate'),jsHeapMiB:(await cmd('Runtime.getHeapUsage')).usedSize/1048576,painted:await ev('Number(document.documentElement.dataset.painted||0)'),webglError:await ev("document.querySelector('canvas').getContext('webgl2').getError()")}
     console.log(key,rec)
   }
   if(view==='full'&&mode==='C'&&side==='red'){
     await click(594,370);await until("document.querySelector('output')?.textContent.includes('(4, 9)')")
     await click(493,230);await until("!document.querySelector('output')")
   }
   if((view==='full'||(view==='board'&&angles===8&&!stress))&&mode==='C'&&side==='red'){
     await ev("document.querySelectorAll('button')[1].click()")
     await wait(1600);await take('casting-'+view+'-'+angles)
     await wait(4800)
     const frames=resolve('.local-ai/ink-motion-'+view+angles);await mkdir(frames,{recursive:true})
     await ev("document.querySelectorAll('button')[1].click()")
     for(let i=0;i<36;i++){
       if(i===0)await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:720,y:350,button:'left',clickCount:1})
       await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',x:720-i*10,y:350,buttons:1})
       const shot=await cmd('Page.captureScreenshot',{format:'jpeg',quality:82})
       await writeFile(resolve(frames,String(i).padStart(3,'0')+'.jpg'),Buffer.from(shot.data,'base64'));await wait(90)
     }
     await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:370,y:350,button:'left',clickCount:1})
   }
   errorsByCase[key]=errors.slice()
   if(errors.length)throw Error(errors.join(' | '))
   await writeFile(output+'/'+(pilot?'pilot':'metrics')+'.json',JSON.stringify({browser,renderer,results,errorsByCase},null,2))
 }
 if(!pilot){
   for(const layer of ['red','black','both']){
     await cmd('Page.navigate',{url:'http://127.0.0.1:5173/fixtures/spirit-master.html?mode=C&view=depth&layer='+layer})
     await until("document.documentElement.dataset.painted==='"+(layer==='both'?2:1)+"'")
     await wait(300)
     const {data}=await cmd('Page.captureScreenshot',{format:'png'})
     await writeFile(resolve('.local-ai','ink-depth-'+layer+'.png'),Buffer.from(data,'base64'))
     if(layer==='both')await take('occlusion')
   }
 }
}finally{clearTimeout(watchdog);if(proc.exitCode===null)await send('Browser.close').catch(()=>{})}
