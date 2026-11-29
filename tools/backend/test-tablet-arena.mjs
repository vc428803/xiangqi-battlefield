import assert from 'node:assert/strict'
import {createServer} from 'vite'
import react from '@vitejs/plugin-react'
import {withBrowser} from '../ink/browser.mjs'

const host=await createServer({configFile:false,plugins:[react()],cacheDir:'.local-ai/tablet-arena-cache',
 server:{host:'127.0.0.1',port:0,watch:{ignored:['**/.local-ai/**']}}})
try{
 await host.listen()
 await withBrowser(async({cmd,wait,errors})=>{
  const read=async expression=>{
   const r=await cmd('Runtime.evaluate',{expression,returnByValue:true})
   if(r.exceptionDetails)throw Error(r.exceptionDetails.text)
   return r.result.value
  }
  async function point(label){
   const q='button[aria-label="'+label+'"]'
   for(let i=0;i<120;i++){
    const p=await read(`(()=>{const e=document.querySelector(${JSON.stringify(q)});if(!e?.style.left)return null;
     const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
    if(p)return p
    await wait(200)
   }
   throw Error('Missing projected square '+label+' '+errors.join('; '))
  }
  const touch=(type,points)=>cmd('Input.dispatchTouchEvent',{type,touchPoints:points})
  async function tap(label){const p=await point(label);await touch('touchStart',[p]);await touch('touchEnd',[])}
  await cmd('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
  for(const [width,height] of [[768,1024],[1024,768]]){
   await cmd('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:1})
   await cmd('Page.navigate',{url:host.resolvedUrls.local[0]+'tools/backend/tablet-arena.html'})
   await point('法修 B8')
   const roles={GENERAL:2,ADVISOR:4,ELEPHANT:4,CHARIOT:4,HORSE:4,CANNON:4,SOLDIER:10}
   for(const [role,count] of Object.entries(roles)){
    assert.equal(await read('Number(document.documentElement.dataset.ink'+role+')'),count)
   }
   const canvas=await read('document.querySelector("canvas").getBoundingClientRect().toJSON()')
   assert.equal(canvas.width,width);assert.ok(canvas.height>=height*.86)
   for(const [role,from,to,kind] of [
    ['體修','C10','E8','移動'],['陣法師','D10','E9','移動'],
    ['掌門','E10','E9','移動'],['劍修','A10','A8','移動'],
    ['遁修','B10','C8','移動'],['散修','A7','A6','移動'],['法修','B8','B1','吃子'],
   ]){
    await tap(role+' '+from)
    await tap(kind+' '+to)
    const settled='document.body.innerText.includes('+JSON.stringify(from+' → '+to)+')'
    for(let i=0;i<30&&!await read(settled);i++)await wait(100)
    assert.ok(await read(settled),role+' did not settle '+from+' → '+to)
    if(role==='法修'){
     // The captured horse briefly occupies the painted batch, then leaves it.
     for(let i=0;i<40&&await read('document.documentElement.dataset.inkHORSE')!=='3';i++)await wait(50)
     assert.equal(await read('document.documentElement.dataset.inkHORSE'),'3')
     const paths=await read("performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname)")
     for(const name of Object.keys(roles))for(const map of ['cardinal-red.webp','diagonal-red.webp','cloth.png']){
      assert.ok(paths.includes('/portraits/'+name+'/'+map),'Missing painted asset '+name+'/'+map)
     }
     assert.deepEqual(paths.filter(path=>path.endsWith('.glb')&&!path.includes('/gate-')),[])
    }
    await read('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="重設測試局").click()')
    await point(role+' '+from)
   }
   await read('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="體修吃子測試").click()')
   await tap('體修 C10')
   await tap('吃子 E8')
   await pointAfterCapture()
   console.log(JSON.stringify({width,height,canvas,verifiedRoles:7,elephantCapture:'C10 → E8',input:'emulated touch'}))
  }
  assert.deepEqual(errors,[])
  async function pointAfterCapture(){
   const captured='document.body.innerText.includes("C10 → E8（吃子）")'
   for(let i=0;i<30&&!await read(captured);i++)await wait(100)
   assert.ok(await read(captured),'elephant capture did not settle')
  }
 })
}finally{await host.close()}
