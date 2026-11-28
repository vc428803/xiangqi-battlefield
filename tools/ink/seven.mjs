import {mkdir,writeFile} from 'node:fs/promises'
import {withBrowser} from './browser.mjs'
const [name='board',query='',role='GENERAL']=process.argv.slice(2)
await withBrowser(async({cmd,errors,wait,send})=>{
  if(name==='mobile')await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:840,deviceScaleFactor:1,mobile:true})
  await mkdir('.local-ai/sect-frames',{recursive:true})
  await cmd('Network.enable');await cmd('Network.setCacheDisabled',{cacheDisabled:true})
  const ev=async expression=>(await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value
  async function until(predicate){for(let i=0;i<260;i++){if(await ev(predicate))return;await wait(100)}throw Error(predicate+JSON.stringify(errors))}
  async function photo(key){const {data}=await cmd('Page.captureScreenshot',{format:'jpeg',quality:94});await writeFile((/-[0-9]+$/.test(key)?'.local-ai/sect-frames/':'docs/seven-sects/')+key+'.jpg',Buffer.from(data,'base64'))}
  await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`window.allocations=[];const allocate=WebGL2RenderingContext.prototype.texStorage2D;WebGL2RenderingContext.prototype.texStorage2D=function(target,levels,fmt,w,h){if((w===768&&h===896)||(w===384&&h===448)){let bytes=0;for(let m=0;m<levels;m++)bytes+=Math.max(1,w>>m)*Math.max(1,h>>m)*4;window.allocations.push(bytes)}return allocate.call(this,target,levels,fmt,w,h)}`})
  await cmd('Page.navigate',{url:'http://127.0.0.1:5173/fixtures/seven-sects.html?'+query})
  await until("document.documentElement.dataset.ready==='yes'"+(role==='none'?'':" && +document.documentElement.dataset.ink"+role+">0"))
  const cold=await ev('performance.now()')
  const info=await ev("(()=>{const c=document.querySelector('.stage canvas');return {canvas:[c.width,c.height],dpr:devicePixelRatio,webglError:c.getContext('webgl2').getError(),counts:Object.fromEntries(Object.entries(document.documentElement.dataset).filter(([k])=>k.startsWith('ink')))}})()")
  await wait(1100);await photo(name)
  if(name==='board'||name==='orbit'||name==='combat'){
    await ev("document.documentElement.dataset.motion='"+(name==='combat'?'combat':'still')+"';document.documentElement.dataset.measure='start'")
    if(name==='combat')await ev("window.dispatchEvent(new Event('sects-replay'))")
    await until("document.documentElement.dataset.measure==='done'")
    const result=await ev('JSON.parse(document.documentElement.dataset.result)')
    const gpu=(await send('SystemInfo.getInfo')).gpu.auxAttributes.glRenderer
    await writeFile('docs/seven-sects/'+name+'.json',JSON.stringify({coldMs:cold,gpu,browser:(await send('Browser.getVersion')).product,...info,...result,textureBytes:await ev('window.allocations.reduce((a,b)=>a+b,0)'),errors},null,2))
  }
  if(query.includes('replay=')||name==='orbit'){
    if(name!=='orbit')await ev("window.dispatchEvent(new Event('sects-replay'))")
    const times=[];for(let i=0;i<14;i++){await wait(70);times.push(await ev('performance.now()'));await photo(name+'-'+i)}
    await writeFile('.local-ai/sect-frames/'+name+'-times.json',JSON.stringify(times))
    if(name!=='orbit'){await until("document.documentElement.dataset.phase==='ROUND_COMPLETE'");await photo(name+'-settled');await writeFile('docs/seven-sects/'+name+'-orders.json',JSON.stringify({orders:JSON.parse(await ev('document.documentElement.dataset.replayResult')),outcome:JSON.parse(await ev('document.documentElement.dataset.outcome'))},null,2))}
  }
  if(name==='board'){
    const pick=async(x,y)=>{for(const type of ['mousePressed','mouseReleased'])await cmd('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});await wait(100);return ev('document.documentElement.dataset.selected')}
    const points=await ev(`(async()=>{
      const {realmCamera}=await import('/src/game/realm/framing.ts')
      const {PerspectiveCamera,Vector3}=await import('/node_modules/.vite/deps/three.js')
      const rect=document.querySelector('canvas').getBoundingClientRect(),fit=realmCamera(rect.width/rect.height,48)
      const camera=new PerspectiveCamera(48,rect.width/rect.height,.1,1000)
      camera.position.copy(fit.position);camera.lookAt(fit.target);camera.updateMatrixWorld()
      return [-4.5,4.5].map(z=>{const p=new Vector3(0,.52,z).project(camera);return [rect.left+(1+p.x)*rect.width/2,rect.top+(1-p.y)*rect.height/2]})
    })()`)
    const black=await pick(...points[0]),red=await pick(...points[1])
    if(black!=='black-GENERAL-4'||red!=='red-GENERAL-4')throw Error('Selection '+black+' / '+red)
  }
  if(name==='gallery'){
    const rotations=[]
    for(let step=0;step<8;step++){
      const label=await ev("Array.from(document.querySelectorAll('nav button')).find(b=>b.textContent.includes('轉向')).textContent")
      if(!label.includes(String(step*45)+'°'))throw Error('Gallery angle '+label)
      rotations.push(await ev('performance.now()'));await photo('gallery-'+step)
      await ev("Array.from(document.querySelectorAll('nav button')).find(b=>b.textContent.includes('轉向')).click()")
      await wait(200)
    }
    await writeFile('.local-ai/sect-frames/gallery-times.json',JSON.stringify(rotations))
  }
  if(errors.length)throw Error(errors.join('\n'))
})
