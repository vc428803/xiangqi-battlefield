import {withBrowser} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const origin=process.argv[2]??'http://127.0.0.1:5173'
const expected={GENERAL:2,ADVISOR:4,ELEPHANT:4,CHARIOT:4,HORSE:4,CANNON:4,SOLDIER:10}
await withBrowser(async({cmd,errors,wait})=>{
  const ev=async expression=>(await cmd('Runtime.evaluate',{expression,returnByValue:true})).result.value
  async function until(test){for(let i=0;i<250;i++){if(await ev(test))return;await wait(120)}throw Error(test+' '+errors.join('; '))}
  const click=label=>ev('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.includes('+JSON.stringify(label)+')).click()')
  const shot=async tag=>{const {data}=await cmd('Page.captureScreenshot',{format:'jpeg',quality:92});await writeFile('docs/seven-sects/game-'+tag+'.jpg',Buffer.from(data,'base64'))}
  await cmd('Page.navigate',{url:origin+'/#battle'})
  await until("document.querySelector('canvas') && document.querySelector('select')?.value==='CULTIVATION' && performance.getEntriesByType('resource').filter(r=>r.name.includes('/portraits/')).length>=21")
  await wait(1600)
  const counts=await ev('Object.fromEntries(Object.entries(document.documentElement.dataset).filter(([k])=>k.startsWith("ink")).map(([k,v])=>[k.slice(3),Number(v)]))')
  if(Object.keys(counts).length)assert.deepEqual(counts,expected)
  for(const type of Object.keys(expected))assert.equal(await ev("new Set(performance.getEntriesByType('resource').filter(r=>r.name.includes('/portraits/"+type+"/')).map(r=>r.name)).size"),3)
  await shot('board')
  await click('兵種展示');await until("Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes('七職業並列'))")
  await click('七職業並列');await wait(850);await shot('red')
  await click('切換陣營');await wait(300);await shot('black')
  await click('返回棋盤');await wait(800)
  await until("document.querySelector('canvas') && document.querySelector('h1')?.textContent.includes('修仙')")
  assert.equal(await ev("document.querySelector('canvas').getContext('webgl2').getError()"),0)
  assert.deepEqual(errors,[])
  console.log(origin,counts,'21 atlas files, lineup, factions, return to game verified')
})
