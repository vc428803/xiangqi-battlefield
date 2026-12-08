import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import react from '@vitejs/plugin-react'
import {withBrowser} from '../ink/browser.mjs'
import {privateFiles} from '../../server/web-files.mjs'

const capture=process.argv.includes('--screenshots')
const flowOnly=process.argv.includes('--match-flow-only')
const hallOnly=process.argv.includes('--practice-hall-only')
const output='.local-ai/arena-layout-review'
if(capture)await mkdir(output,{recursive:true})
const host=await createServer({configFile:false,envDir:false,plugins:[react()],cacheDir:'.local-ai/tablet-arena-cache',
 optimizeDeps:{entries:['tools/backend/tablet-arena.html']},
 server:{host:'127.0.0.1',port:0,fs:{strict:true,deny:privateFiles},watch:{ignored:['**/.local-ai/**']}}})
try{
 await host.listen()
 await withBrowser(async({cmd,wait,errors})=>{
  const fixture=host.resolvedUrls.local[0]+'tools/backend/tablet-arena.html'
  const read=async expression=>{
   const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
   if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text)
   return r.result.value
  }
  async function until(expression){
   for(let i=0;i<60;i++){if(await read(expression))return;await wait(100)}
   throw Error('Browser assertion timed out: '+expression+'\n'+await read('document.querySelector(".arena-live,.practice-hall")?.innerText.slice(0,350)')+'\n'+errors.join('\n'))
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
  async function tapPoint(p){await touch('touchStart',[p]);await wait(60);await touch('touchEnd',[])}
  async function tap(label){await tapPoint(await point(label))}
  async function clickPoint(p,isTouch){
   if(isTouch)return tapPoint(p)
   await cmd('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1})
   await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1})
  }
  async function controlPoint(selector){
   const p=await read(`(()=>{const button=document.querySelector(${JSON.stringify(selector)});const r=button.getBoundingClientRect()
    const x=r.x+r.width/2,y=r.y+r.height/2
    return {x,y,hit:button.contains(document.elementFromPoint(x,y))}})()`)
   assert.ok(p.hit,selector+' is obscured')
   return {x:p.x,y:p.y}
  }
  async function touchControl(selector){await tapPoint(await controlPoint(selector))}
  const dockFits=`(()=>{
   const dock=document.querySelector('.hud-controls').getBoundingClientRect()
   const board=document.querySelector('canvas').getBoundingClientRect()
   const controls=[...document.querySelectorAll('.hud-controls > .hud-button,.hud-controls summary')]
   return document.documentElement.scrollWidth<=innerWidth&&board.bottom<=dock.top&&dock.bottom<=innerHeight&&
    controls.every(node=>{const r=node.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth})
  })()`
  if(hallOnly){await checkPracticeHall();assert.deepEqual(errors,[]);return}
  await cmd('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
  for(const [width,height] of flowOnly?[]:[[768,1024],[1024,768]]){
   await cmd('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:1})
   await cmd('Page.navigate',{url:host.resolvedUrls.local[0]+'tools/backend/tablet-arena.html'})
   await point('法修 B8')
   assert.equal(await read("document.querySelector('.arena-realm').hasAttribute('data-backdrop')"),false)
   const roles={GENERAL:2,ADVISOR:4,ELEPHANT:4,CHARIOT:4,HORSE:4,CANNON:4,SOLDIER:10}
   for(const [role,count] of Object.entries(roles)){
    assert.equal(await read('Number(document.documentElement.dataset.ink'+role+')'),count)
   }
   const canvas=await read('document.querySelector("canvas").getBoundingClientRect().toJSON()')
   assert.equal(canvas.width,width);assert.ok(canvas.height>=height*.82,JSON.stringify({width,height,canvas}))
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
  if(!flowOnly){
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
   const reserved=await read("['.arena-top','.arena-foot'].reduce((sum,key)=>sum+document.querySelector(key).getBoundingClientRect().height,0)")
   assert.ok(boardHeight>=height-reserved-2,JSON.stringify({width,height,boardHeight,reserved}))
   await screenshot('peak-turn-'+width)
  }
  }
  for(const [width,height] of [[768,1024],[1024,768],[390,844]]){
   await cmd('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:1})
   await cmd('Page.navigate',{url:fixture+'?full'})
   await point('法修 B8')
   await until('document.querySelector(".hud-clock time")?.textContent.startsWith("00:")')
   await until(dockFits)
   await tap('法修 B8');await tap('吃子 B1')
   await tap('陣法師 D1');await tap('移動 E2')
   const logToggle='button[aria-controls="arena-move-log"]'
   await touchControl(logToggle)
   await until("document.querySelectorAll('.arena-log:not([hidden]) li').length===2")
   await until(`(()=>{
    const log=document.querySelector('.arena-log').getBoundingClientRect()
    const board=document.querySelector('canvas').getBoundingClientRect()
    return ${width<height?'log.top>=board.bottom-1':'log.left>=board.right-1'}
   })()`)
   await screenshot('move-log-'+width)
   await touchControl('.arena-log-header button')
   await until(`document.querySelector('.arena-log').hidden&&document.querySelector('canvas').getBoundingClientRect().width===${width}&&
    document.querySelector('canvas').getBoundingClientRect().bottom+1>=document.querySelector('.arena-foot').getBoundingClientRect().top`)
   // Let the previous move animation and the resized camera settle before touching the final capture.
   await wait(800)
   await tap('法修 B1')
   await until("document.querySelector('.hud-context strong')?.textContent==='法修 · 炮'")
   await tap('吃子 E1')
   await until("document.querySelector('.match-conclusion[open] h2')?.textContent==='論道勝利'")
   assert.ok(await read("document.querySelector('.conclusion-reason').textContent.includes('吃掉了敵方掌門')"))
   await screenshot('board-result-'+width)
   await touchControl('.conclusion-actions button')
   await touchControl('.conclusion-reopen')
   await until("!!document.querySelector('.match-conclusion[open]')")
  }
  await touchControl('.conclusion-actions button')
  for(const [width,height] of [[320,650],[844,390]]){
   await cmd('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:1})
   await until(`innerWidth===${width}&&(${dockFits})`)
  }
  const tacticalToggle='button[aria-label="俯視視角"]'
  for(const [device,width,height] of [['desktop',1440,900],['phone',390,844],['tablet',1024,768]]){
   const isTouch=device!=='desktop'
   await cmd('Emulation.setTouchEmulationEnabled',{enabled:isTouch,maxTouchPoints:5})
   await cmd('Emulation.setDeviceMetricsOverride',{width,height,mobile:isTouch,deviceScaleFactor:1})
   await cmd('Page.navigate',{url:fixture+'?full'})
   const click=p=>clickPoint(p,isTouch)
   const angled=await point('掌門 E10')
   await click(await controlPoint(tacticalToggle))
   await until(`document.querySelector('${tacticalToggle}').getAttribute('aria-pressed')==='true'&&
    document.querySelector('.arena-realm').dataset.view==='tactical'&&document.querySelectorAll('.arena-marker-glyph').length===32`)
   const overhead=await point('掌門 E10')
   assert.ok(Math.hypot(overhead.x-angled.x,overhead.y-angled.y)>12,'Camera did not switch to overhead')
   await click(await point('法修 B8'))
   await until(`!!document.querySelector('.arena-marker.move[aria-label="移動 B7"]')&&
    !!document.querySelector('.arena-marker.attack[aria-label="吃子 B1"]')`)
   await screenshot('tactical-'+device)
   // Begin from a real pointer click, then observe the timing inside the render loop.
   await read(`(()=>{
    window.pickDuringCapture=new Promise(resolve=>{
     const deadline=performance.now()+4000
     const observe=()=>{
      const button=document.querySelector('.arena-marker[aria-label="陣法師 D1"]')
      if(button?.style.left&&document.querySelector('.arena-last-move[data-from="B8"][data-to="B1"]')){
       const {x,y,width,height}=button.getBoundingClientRect()
       const hit=button.contains(document.elementFromPoint(x+width/2,y+height/2))
       const ghostVisible=document.documentElement.dataset.inkHORSE==='4'
       if(hit&&ghostVisible){
        button.click()
        requestAnimationFrame(()=>resolve({hit,ghostVisible,selected:document.querySelector('.hud-context strong')?.textContent}))
        return
       }
      }
      if(performance.now()<deadline)requestAnimationFrame(observe)
      else resolve({selected:null,ghostVisible:false})
     }
     requestAnimationFrame(observe)
    })
   })()`)
   await click(await point('吃子 B1'))
   assert.deepEqual(await read('window.pickDuringCapture'),{hit:true,ghostVisible:true,selected:'陣法師 · 士'})
   await until(`document.documentElement.dataset.inkHORSE==='3'&&
    document.querySelector('.arena-last-move line')?.getAttribute('x2')?.endsWith('%')`)
   await screenshot('tactical-previous-'+device)
   await click(await controlPoint(tacticalToggle))
   await until(`document.querySelector('.arena-realm').dataset.view==='perspective'&&
    document.querySelector('${tacticalToggle}').getAttribute('aria-pressed')==='false'&&
    document.querySelectorAll('.arena-marker-glyph').length===1`)
   await point('移動 E2')
   await click(await controlPoint('button[aria-label="移動 E2"]'))
   await until(`!!document.querySelector('.arena-last-move[data-from="D1"][data-to="E2"]')`)
   console.log(JSON.stringify({device,width,height,tactical:true,selectedDuringCapture:true,input:isTouch?'emulated touch':'mouse'}))
  }
  for(const [device,width,height] of [['desktop',1440,900],['tablet',1024,768],['phone',390,844]]){
   const isTouch=device!=='desktop'
   await cmd('Emulation.setTouchEmulationEnabled',{enabled:isTouch,maxTouchPoints:5})
   await cmd('Emulation.setDeviceMetricsOverride',{width,height,mobile:isTouch,deviceScaleFactor:1})
   await cmd('Page.navigate',{url:fixture+'?midgame'})
   await point('法修 E8')
   const boardHeight=await read("document.querySelector('canvas').getBoundingClientRect().height")
   assert.equal(await read("document.querySelector('.hud-context small').textContent"),'已走 12 手')
   await clickPoint(await controlPoint('button[aria-label="法修 E8"]'),isTouch)
   await until(`(()=> {
    const selected=document.querySelector('.arena-marker[aria-current=true]')
    const target=document.querySelector('.arena-marker.attack[aria-label="吃子 E5"]')
    const hint=document.querySelector('.hud-movement-hint')
    return document.querySelector('.arena-realm').dataset.view==='perspective'&&
     selected?.getAttribute('aria-label')==='法修 E8'&&selected.querySelector('.arena-marker-glyph')?.textContent==='炮'&&
     target?.style.left&&target.querySelector('.arena-marker-glyph')?.textContent==='卒'&&
     document.querySelector('.hud-context strong')?.textContent==='法修 · 炮'&&hint?.textContent.includes('吃子須恰隔一子')&&
     hint.getBoundingClientRect().bottom<=document.querySelector('.hud-controls').getBoundingClientRect().bottom&&
     getComputedStyle(selected,'::before').borderTopWidth==='2px'&&getComputedStyle(target,'::before').borderTopWidth==='2px'
   })()`)
   assert.ok(await read(dockFits))
   assert.equal(await read("document.querySelector('canvas').getBoundingClientRect().height"),boardHeight,'Selecting a piece resized the board')
   await screenshot('midgame-selection-'+device)
   await clickPoint(await controlPoint('button[aria-label="吃子 E5"]'),isTouch)
   await until(`document.querySelector('.hud-previous').textContent.includes('法修吃散修E8 → E5')&&
    !document.querySelector('.arena-marker[aria-current=true],.arena-marker.attack')&&
    !!document.querySelector('.arena-last-move[data-from="E8"][data-to="E5"]')`)
   console.log(JSON.stringify({device,width,height,plies:13,perspectiveCapture:'E8 → E5',input:isTouch?'emulated touch':'mouse'}))
  }
  await cmd('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
  for(const width of flowOnly?[]:[1300,390]){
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
  await cmd('Emulation.setDeviceMetricsOverride',{width:768,height:1024,mobile:true,deviceScaleFactor:1})
  await cmd('Page.navigate',{url:fixture+'?camera'})
  const initial=await point('法修 B8')
  const canvas=await read('document.querySelector("canvas").getBoundingClientRect().toJSON()')
  const drag={x:canvas.x+canvas.width*.48,y:canvas.y+canvas.height*.44}
  await touch('touchStart',[drag]);await touch('touchMove',[{x:drag.x+85,y:drag.y+34}]);await touch('touchEnd',[])
  const distance=`(()=>{const r=document.querySelector('[aria-label="法修 B8"]').getBoundingClientRect();
   return Math.hypot(r.x+r.width/2-${initial.x},r.y+r.height/2-${initial.y})})()`
  await until(distance+'>6')
  const reset=await controlPoint('.hud-controls button:first-child')
  await cmd('Emulation.setTouchEmulationEnabled',{enabled:false})
  await cmd('Input.dispatchMouseEvent',{type:'mousePressed',...reset,button:'left',clickCount:1})
  await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',...reset,button:'left',clickCount:1})
  await until(distance+'<3')
  console.log('Verified alternating touch play through capture, responsive history, result dialog and camera reset.')
  await checkPracticeHall()
  assert.deepEqual(errors,[])
  async function checkPracticeHall(){
   // Keep the test canvas readable after a frame so we can measure the rendered silhouette itself.
   await cmd('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{
    if(location.hash!=='#practice')return
    const original=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(kind,options){
     return original.call(this,kind,kind==='webgl2'||kind==='webgl'?{...options,preserveDrawingBuffer:true}:options)
    }
   })()`})
   const devices=[['desktop',1280,720],['tablet',1024,768],['tablet-portrait',768,1024],['phone',390,844],['phone-narrow',320,640]]
   const roles=['GENERAL','ADVISOR','ELEPHANT','CHARIOT','HORSE','CANNON','SOLDIER']
   function portraitReady(role,faction){
    const stem=role==='CANNON'?'spell':role.toLowerCase()
    const file=`/practice-${stem}-turntable${faction==='black'?'-black':''}.webp`
    return `document.querySelector('.practice-stage-view')?.matches('[data-role="${role}"][data-faction="${faction}"]')&&
     performance.getEntriesByType('resource').some(entry=>new URL(entry.name).pathname.endsWith(${JSON.stringify(file)})&&
      !new URL(entry.name).searchParams.has('import'))`
   }
   for(const [device,width,height] of devices){
    const isTouch=device!=='desktop'
    await cmd('Emulation.setTouchEmulationEnabled',{enabled:isTouch,maxTouchPoints:5})
    await cmd('Emulation.setDeviceMetricsOverride',{width,height,mobile:isTouch,deviceScaleFactor:1})
    await cmd('Page.navigate',{url:fixture+'?device='+device+'#practice'})
    await point('體修 C10')
    await until(`document.querySelector('.arena-realm')?.dataset.backdrop==='ink-cloud-sea'&&
     getComputedStyle(document.querySelector('.solo-practice')).backgroundImage.includes('solo-ink-cloud-sea.webp')&&
     performance.getEntriesByType('resource').some(entry=>new URL(entry.name).pathname.endsWith('/solo-ink-cloud-sea.webp'))`)
    assert.equal(await read("getComputedStyle(document.querySelector('.arena-realm')).backgroundImage"),'none')
    assert.ok(await read(`(()=>{
     const practice=document.querySelector('.solo-practice')
     return practice.scrollWidth<=practice.clientWidth+1&&[...practice.querySelectorAll('.solo-practice-actions button,.chess-toolbar > button')]
      .every(button=>button.getBoundingClientRect().height>=44)
    })()`),'Solo practice page or controls overflow the viewport')
    if(device==='desktop')assert.ok(await read(`(()=>{
     const board=document.querySelector('.arena-realm').getBoundingClientRect()
     return Math.abs(board.x+board.width/2-innerWidth/2)<3&&board.bottom<=innerHeight
    })()`),'Desktop practice board is centered and fits within the page')
    assert.ok(await read(`(()=>{
     const canvas=document.querySelector('.arena-realm canvas')
     const sample=document.createElement('canvas');sample.width=5;sample.height=5
     const context=sample.getContext('2d');context.drawImage(canvas,0,0,5,5)
     const data=context.getImageData(0,0,5,5).data
     return data[3]<24&&data[(2*5+2)*4+3]>128
    })()`),'Solo chessboard must leave the backdrop visible around the 3D island')
    if(device==='desktop'||device==='phone'||device==='tablet')await screenshot('solo-page-perspective-'+device)
    await press('[aria-label="俯視視角"]')
    await until("document.querySelector('.arena-realm')?.dataset.view==='tactical'")
    const boardWidth="document.querySelector('.arena-realm').getBoundingClientRect().width"
    const widthBeforeSelection=await read(boardWidth)
    await clickPoint(await point('體修 C10'),isTouch)
    assert.equal(await read(boardWidth),widthBeforeSelection,'Piece details changed the solo board width')
    if(device==='desktop'||device==='phone')await screenshot('solo-page-tactical-'+device)
    await clickPoint(await point('移動 E8'),isTouch)
    await until("document.body.innerText.includes('C10 → E8')")
    await press('.solo-practice-actions button:last-of-type')
    await until("document.querySelector('.practice-hall h1')?.textContent==='演武殿'&&"+portraitReady('CANNON','red'))
    assert.equal(await read("document.querySelectorAll('.practice-roster button').length"),7)
    await checkLayout()
    const stageHeight=()=>read("document.querySelector('.practice-stage-view canvas').getBoundingClientRect().height")
    const openingHeight=await stageHeight()
    if(device==='desktop'||device==='phone-narrow'){
     const factions=device==='desktop'?['red','black']:['red']
     for(const faction of factions){
      await press(`.practice-stage-controls button[data-faction=${faction}]`)
      for(const [index,role] of roles.entries()){
       await press(`.practice-roster button:nth-child(${index+1})`)
       await until(portraitReady(role,faction))
       await wait(830)
       await checkSilhouette(`${device} ${role} ${faction}`)
       if(device==='desktop'){
        assert.equal(await stageHeight(),openingHeight,'Role change resized the desktop stage')
        await screenshot(`practice-roster-${role.toLowerCase()}-${faction}`)
       }
      }
     }
     await press('.practice-stage-controls button[data-faction=red]')
     console.log(`Verified all seven illustrated roles in ${device} (${factions.join(', ')}).`)
    }
    await press('.practice-roster button:nth-child(6)')
    await until("document.querySelector('#practice-piece-title')?.textContent==='法修 · 炮'&&"+portraitReady('CANNON','red'))
    await read("document.querySelector('.practice-hall').scrollTop=0")
    await wait(880)
    const initialBounds=await checkSilhouette(device)
    await screenshot('practice-rwd-'+device)

    const view=await read("document.querySelector('.practice-stage-view canvas').getBoundingClientRect().toJSON()")
    const center={x:Math.round(view.x+view.width*.5),y:Math.round(view.y+view.height*.46)}
    const clip={x:center.x-70,y:center.y-65,width:140,height:130,scale:1}
    const preview=()=>cmd('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:false}).then(result=>result.data)
    const before=await preview()
    const end={x:center.x+107,y:center.y+11}
    if(isTouch){
     await touch('touchStart',[center])
     for(let step=1;step<=5;step++){
      await touch('touchMove',[{x:center.x+(end.x-center.x)*step/5,y:center.y+(end.y-center.y)*step/5}])
      await wait(55)
     }
     await wait(120)
     await touch('touchEnd',[])
    }else{
     await cmd('Input.dispatchMouseEvent',{type:'mousePressed',...center,button:'left',buttons:1,clickCount:1})
     await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',...end,button:'left',buttons:1})
     await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',...end,button:'left',buttons:0,clickCount:1})
    }
    await wait(isTouch?620:280)
    const rotated=await preview()
    assert.notEqual(rotated,before,device+' gallery camera did not rotate')
    if(isTouch){
     const pair=range=>[{x:center.x-range,y:center.y,id:0},{x:center.x+range,y:center.y,id:1}]
     await touch('touchStart',pair(34))
     for(const range of [42,50,58,66]){await touch('touchMove',pair(range));await wait(60)}
     await wait(120)
     await touch('touchEnd',[])
    }else await cmd('Input.dispatchMouseEvent',{type:'mouseWheel',...center,deltaX:0,deltaY:-160})
    await wait(isTouch?620:280)
    assert.notEqual(await preview(),rotated,device+' gallery camera did not zoom')
    const zoomBounds=await checkSilhouette(device+' after zoom')
    await press('.practice-stage-controls button[data-faction=black]')
    await until("document.querySelector('#practice-piece-title')?.textContent==='法修 · 砲'&&"+portraitReady('CANNON','black'))
    await press(device==='desktop'?'.practice-demo':'button[aria-label="吃子 F3"]')
    await until("document.querySelector('.practice-lesson-result').textContent.includes('吃子完成 · B3 → F3')&&"+
     "!!document.querySelector('[aria-label=\"炮架 D3\"]')&&!!document.querySelector('[aria-label=\"砲 F3\"]')&&"+
     "document.querySelector('.practice-stage-view').dataset.cue==='capture'")
    if(device==='tablet'||device==='desktop')await screenshot('practice-rwd-capture-'+device)
    await press('.practice-demo')
    await until("!!document.querySelector('button[aria-label=\"吃子 F3\"]')")
    if(device==='phone'){
     await cmd('Emulation.setDeviceMetricsOverride',{width:844,height:390,mobile:true,deviceScaleFactor:1})
     await read("document.querySelector('.practice-hall').scrollTop=0")
     await until("innerWidth===844&&document.querySelector('.practice-stage-view canvas')?.getBoundingClientRect().height<300")
     await until("document.querySelector('#practice-piece-title')?.textContent==='法修 · 砲'")
     await checkLayout()
     await checkSilhouette('phone after orientation change')
     await screenshot('practice-rwd-phone-landscape')
    }
    await press('.practice-hall-header button')
    await until("document.body.innerText.includes('C10 → E8')&&!!document.querySelector('.arena-realm canvas')")
    console.log(JSON.stringify({device,width,height,practiceRoles:7,capture:'B3 → F3',rotation:true,zoom:true,practicePreserved:true,
     initialBounds,zoomBounds}))

    async function press(selector){
     await read('document.querySelector('+JSON.stringify(selector)+').scrollIntoView({block:"nearest"})')
     await clickPoint(await controlPoint(selector),isTouch)
    }
   }
   async function checkLayout(){
    assert.ok(await read(`(()=>{
     const hall=document.querySelector('.practice-hall')
     const controls=[...hall.querySelectorAll('.practice-roster button,.practice-stage-controls button,.practice-hall-header :is(a,button)')]
     return hall.scrollWidth<=hall.clientWidth+1&&controls.every(node=>{
      const {left,right,height}=node.getBoundingClientRect()
      return left>=0&&right<=hall.clientWidth+.5&&height>=44&&node.scrollWidth<=node.clientWidth+1
     })
    })()`),'Practice header or controls overflow the available width')
   }
   async function checkSilhouette(label){
    const bounds=await read(`(()=>{
     const canvas=document.querySelector('.practice-stage-view canvas')
     const copy=document.createElement('canvas')
     const {width,height}=canvas
     copy.width=width;copy.height=height
     const ctx=copy.getContext('2d',{willReadFrequently:true});ctx.drawImage(canvas,0,0)
     const {data}=ctx.getImageData(0,0,width,height)
     let left=width,top=height,right=-1,bottom=-1
     for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      if(data[(y*width+x)*4+3]<128)continue
      left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)
     }
     return {left,top,right,bottom,width,height}
    })()`)
    const {left,top,right,bottom,width,height}=bounds
    // The illustrated dais is part of the backdrop. Measure the actor against the shorter axis.
    const minimumWidth=Math.min(width,height)*.23
    assert.ok(right-left>minimumWidth&&bottom-top>height*.3,label+' missing character silhouette '+JSON.stringify(bounds))
    assert.ok(left>2&&top>2&&right<width-3&&bottom<height-3,label+' clipped character or platform '+JSON.stringify(bounds))
    return bounds
   }
  }
  async function pointAfterCapture(){
   const captured='document.body.innerText.includes("C10 → E8") && document.body.innerText.includes("體修吃散修")'
   for(let i=0;i<30&&!await read(captured);i++)await wait(100)
   assert.ok(await read(captured),'elephant capture did not settle')
  }
 })
}finally{await host.close()}
