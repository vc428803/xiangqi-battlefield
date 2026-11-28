import assert from 'node:assert/strict'
import {writeFile,mkdir} from 'node:fs/promises'
import {withBrowser} from '../ink/browser.mjs'
const out='docs/account/'
await mkdir(out,{recursive:true})
await withBrowser(async({cmd,wait,errors})=>{
 const ev=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value}
 async function until(expr){for(let i=0;i<180;i++){if(await ev('Boolean('+expr+')'))return;await wait(100)}throw Error(expr)}
 const shot=async file=>{await wait(200);const v=await cmd('Page.captureScreenshot',{format:'jpeg',quality:88});await writeFile(out+file,Buffer.from(v.data,'base64'))}
 await cmd('Page.navigate',{url:'http://127.0.0.1:4181/'})
 await until("document.querySelector('canvas') && document.querySelector('.account-trigger')");await wait(2200)
 await shot('world.jpg')
 await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:840,deviceScaleFactor:1,mobile:true})
 await ev("document.querySelector('.account-trigger').click()");await until("document.querySelector('dialog[open] button.account-primary:disabled')");await shot('login.jpg')
 await ev("document.querySelector('dialog footer button').click()")
 await ev("(()=>{const q=document.querySelector('.atlas-search input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(q,'玉山主峰');q.dispatchEvent(new Event('input',{bubbles:true}))})()")
 await until("document.querySelector('.peak-results button')");await ev("document.querySelector('.peak-results button').click()")
 await until("document.querySelector('aside').textContent.includes('正式領地戰尚未開放')")
 await ev("document.querySelector('.challenge').click()");await until("document.querySelector('.command-panel')?.textContent.includes('紅 16')")
 await cmd('Page.navigate',{url:'http://127.0.0.1:4181/auth/callback?error=access_denied'})
 await until("document.querySelector('dialog[open] [role=alert]') && location.pathname==='/'")
 await cmd('Page.reload');await until("document.querySelector('.account-trigger')?.textContent.includes('訪客')")
 await cmd('Page.navigate',{url:'http://127.0.0.1:5173/tools/backend/profile-fixture.html'})
 await until("document.querySelector('dialog[open] input')");await shot('profile-mock.jpg')
 await ev("(()=>{const q=document.querySelector('#dao-name');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(q,'青泉');q.dispatchEvent(new Event('input',{bubbles:true}))})()")
 await ev("document.querySelector('form button.account-primary').click()");await until("document.querySelector('dialog section')?.textContent.includes('散修')")
 await ev("Array.from(document.querySelectorAll('dialog footer button')).find(b=>b.textContent==='登出').click()");await until("document.querySelector('.account-trigger').textContent.includes('訪客')")
 assert.deepEqual(errors,[]);console.log('Guest map, Yushan rehearsal, callback fallback, reload, mock onboarding and logout passed.')
})
