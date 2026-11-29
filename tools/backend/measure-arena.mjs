import {createServer} from 'vite'
import react from '@vitejs/plugin-react'
import {withBrowser} from '../ink/browser.mjs'

// Separate browser profile and standalone Vite instance without game backend plugins.
const host=await createServer({configFile:false,optimizeDeps:{entries:['tools/backend/arena-benchmark.html']},cacheDir:'.local-ai/arena-benchmark-vite',plugins:[react()],server:{watch:{ignored:['**/.local-ai/**']},host:'127.0.0.1',port:0}})
try{
 await host.listen()
 await withBrowser(async({cmd,wait,errors})=>{
  const evaluate=async expression=>{
   const r=await cmd('Runtime.evaluate',{expression,returnByValue:true})
   if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text)
   return r.result.value
  }
  await cmd('Page.bringToFront')
  await cmd('Page.navigate',{url:host.resolvedUrls.local[0]+'tools/backend/arena-benchmark.html'})
  for(let i=0;i<120&&!await evaluate("!!document.documentElement.dataset.inkGENERAL");i++){
   if(i%30===0)console.log(await evaluate("({page:location.pathname,canvas:!!document.querySelector('canvas'),title:document.title,state:document.readyState,roles:Object.keys(document.documentElement.dataset),commits:document.body?.dataset.commits})"))
   await wait(250)
  }
  if(!await evaluate("!!document.documentElement.dataset.inkGENERAL"))throw Error('Board never rendered: '+errors.join(';'))
  await evaluate('window.framesSeen=0;requestAnimationFrame(function count(){window.framesSeen++;requestAnimationFrame(count)})')
  for(let i=0;i<=12;i++){
   if(i){await evaluate("document.querySelector('button').click()");await wait(10000)}
   const heap=await cmd('Runtime.getHeapUsage')
   const sample=await evaluate(`({ms:performance.now(),frames:window.framesSeen,commits:Number(document.body.dataset.commits),assets:performance.getEntriesByType('resource').filter(e=>/\\.(glb|webp|png)(?:$|\\?)/.test(e.name)).length})`)
   console.log(JSON.stringify({...sample,heapMiB:Math.round(heap.usedSize/1048576)}))
  }
  if(errors.length)throw Error(errors.join(';'))
 })
}finally{await host.close()}
