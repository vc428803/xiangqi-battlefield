import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import react from '@vitejs/plugin-react'
import {withBrowser} from '../ink/browser.mjs'
import {privateFiles} from '../../server/web-files.mjs'

const capture=process.argv.includes('--screenshots')
const output='.local-ai/arena-ui-implemented'
if(capture)await mkdir(output,{recursive:true})
const host=await createServer({configFile:false,envDir:false,plugins:[react()],cacheDir:'.local-ai/tablet-arena-cache',
 optimizeDeps:{entries:['tools/backend/tablet-arena.html']},
 server:{host:'127.0.0.1',port:0,fs:{strict:true,deny:privateFiles},watch:{ignored:['**/.local-ai/**']}}})
try{
 await host.listen()
 await withBrowser(async({cmd,wait,errors})=>{
  const read=async expression=>{
   const r=await cmd('Runtime.evaluate',{expression,returnByValue:true})
   if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text)
   return r.result.value
  }
  async function until(expression){
   for(let i=0;i<60;i++){if(await read(expression))return;await wait(100)}
   throw Error('Browser assertion timed out: '+expression)
  }
  async function screenshot(name){
   if(!capture)return
   const image=await cmd('Page.captureScreenshot',{format:'png'})
   await writeFile(output+'/'+name+'.png',Buffer.from(image.data,'base64'))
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
   assert.equal(canvas.width,width);assert.ok(canvas.height>=height*.86,JSON.stringify({width,height,canvas}))
   for(const [role,from,to,kind] of [
    ['體修','C10','E8','移動'],['陣法師','D10','E9','移動'],
    ['掌門','E10','E9','移動'],['劍修','A10','A8','移動'],
    ['遁修','B10','C8','移動'],['散修','A7','A6','移動'],['法修','B8','B1','吃子'],
   ]){
    await tap(role+' '+from)
    if(role==='體修'){
     await until('document.querySelector(".hud-count")?.textContent==="2 處可走"')
     assert.equal(await read('document.querySelector(".hud-turn strong").textContent'),'輪到你')
     if(width<height)await screenshot('tablet-portrait')
    }
    await tap(kind+' '+to)
    const settled='document.body.innerText.includes('+JSON.stringify(from+' → '+to)+')'
    for(let i=0;i<30&&!await read(settled);i++)await wait(100)
    assert.ok(await read(settled),role+' did not settle '+from+' → '+to)
    if(role==='法修'){
     assert.equal(await read('document.querySelector(".hud-turn strong").textContent'),'對手行棋')
     assert.ok(await read('document.querySelector(".arena-foot").innerText.includes("法修吃遁修")'))
     // The captured horse briefly occupies the painted batch, then leaves it.
     for(let i=0;i<40&&await read('document.documentElement.dataset.inkHORSE')!=='3';i++)await wait(50)
     assert.equal(await read('document.documentElement.dataset.inkHORSE'),'3')
     if(width>height)await screenshot('tablet-landscape')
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
  const fixture=host.resolvedUrls.local[0]+'tools/backend/tablet-arena.html'
  await cmd('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1})
  await cmd('Page.navigate',{url:fixture+'?view=desktop'})
  await tap('體修 C10')
  await until('document.querySelector(".hud-count")?.textContent==="2 處可走"')
  await screenshot('desktop')
  await read('document.querySelector("button[aria-label=棋位標籤]").click()')
  assert.equal(await read('document.querySelector("button[aria-label=棋位標籤]").getAttribute("aria-pressed")'),'true')
  await read('document.querySelector("summary[aria-label=對局資訊]").click()')
  assert.equal(await read('document.querySelector(".arena-info").open'),true)
  for(const [width,height] of [[1440,900],[768,1024],[390,844]]){
   await cmd('Emulation.setDeviceMetricsOverride',{width,height,mobile:width<=768,deviceScaleFactor:1})
   await cmd('Page.navigate',{url:fixture+'?last-ten'})
   await tap('法修 B1')
   await until(`!!document.querySelector('.hud-count') && !!document.querySelector('[aria-label="吃子 E1"]')`)
   assert.ok(await read('document.querySelector(".hud-previous").textContent.includes("D1 → E2")'))
   assert.equal(await read('document.querySelector(".peak-turn-plaque")?.dataset.ownTurn'),'true')
   assert.equal(await read('document.querySelector(".hud-clock")?.dataset.urgent'),'true')
   assert.ok(await read('document.documentElement.scrollWidth<=innerWidth'))
   const boardHeight=await read('document.querySelector("canvas").getBoundingClientRect().height')
   const reserved=await read("['--hud-height','--hud-foot'].reduce((sum,key)=>sum+parseFloat(getComputedStyle(document.querySelector('.arena')).getPropertyValue(key)),0)")
   assert.ok(boardHeight>=height-reserved-2,JSON.stringify({width,height,boardHeight,reserved}))
   await screenshot('peak-turn-'+width)
  }
  for(const width of [1300,390]){
   await cmd('Emulation.setDeviceMetricsOverride',{width,height:width>600?790:844,mobile:width<=600,deviceScaleFactor:1})
   await cmd('Page.navigate',{url:fixture+'?width='+width+'#lobby'})
   await until('document.querySelector(".room-create") && !document.querySelector(".room-create").disabled')
   await until('document.fonts.status==="loaded"')
   assert.ok(await read('document.documentElement.scrollWidth<=innerWidth'))
   assert.ok(await read('document.querySelector(".room-actions [type=submit]").disabled'))
   await screenshot(width>600?'lobby':'lobby-mobile')
   await read('document.querySelector(".room-actions input").focus()')
   await cmd('Input.insertText',{text:'0123456789ABCDEF'})
   await until('!document.querySelector(".room-actions [type=submit]").disabled')
   if(width>600){
    await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',text:'\r',windowsVirtualKeyCode:13})
    await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
   }else{
    const button=await read('document.querySelector(".room-actions [type=submit]").getBoundingClientRect().toJSON()')
    await touch('touchStart',[{x:button.x+button.width/2,y:button.y+button.height/2}]);await touch('touchEnd',[])
   }
   await until('document.querySelector(".lobby-status").textContent.includes("0123456789abcdef")')
  }
  console.log('Verified desktop HUD, turn change, details, coordinates and desktop/mobile room form.')
  assert.deepEqual(errors,[])
  async function pointAfterCapture(){
   const captured='document.body.innerText.includes("C10 → E8") && document.body.innerText.includes("體修吃散修")'
   for(let i=0;i<30&&!await read(captured);i++)await wait(100)
   assert.ok(await read(captured),'elephant capture did not settle')
  }
 })
}finally{await host.close()}
