import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import react from '@vitejs/plugin-react'
import {createServer} from 'vite'
import {privateFiles} from '../../server/web-files.mjs'
import {withBrowser} from '../ink/browser.mjs'

// Exercise the real browser route and worker with an isolated, in-memory registration.
const catalog = JSON.parse(await readFile('src/features/world/mountains.json', 'utf8'))
const victory = JSON.parse(await readFile('fixtures/computer-victory.json', 'utf8'))
const peak = catalog.find(mountain => mountain.name === '玉山東峰')
assert.ok(peak)
const player = {id: 'practice-player', token: 'local-practice-test'}
let registrations = 0
let rejectSignup = true
let humanMatch = null
let matchDeadline = 0
let reads = 0
let awaitingWorker = false
const serverClockSkew = 420_000
const matchId = '00000000-0000-4000-8000-000000000007'
const rewardId = '00000000-0000-4000-8000-000000000008'
const drawAt = Date.now() + 300_000
const writes = []
const claims = []
const localRewards = process.argv.includes('--isolated-rewards')
const fixtureAccount = `import {accountStore} from '../../features/auth/account'
const actor=${JSON.stringify(player)}
export const account=accountStore({restore:async()=>actor.id,subscribe:()=>()=>{},
 load:async()=>({profile:{display_name:'演武測試修士',avatar_url:null},membership:null,incarnation:null}),
 save:async()=>{},login:async()=>{},logout:async()=>{}})
export const readSectDirectory=async()=>[]
export async function arenaAccessToken(playerId){return !playerId||playerId===actor.id?actor.token:undefined}
async function peak(op,id,signal,method){
 const response=await fetch('/peak-api/'+op+'/'+encodeURIComponent(id),{method,signal,headers:{Authorization:'Bearer '+actor.token}})
 if(!response.ok)throw Error('Peak fixture request failed')
 return response.json()
}
export const readPeak=(id,signal)=>peak('status',id,signal,'GET')
export const enterPeak=id=>peak('enter',id,undefined,'POST')
export const cancelPeak=id=>peak('cancel',id,undefined,'POST')
`
const fixture = {
  name: 'peak-computer-fixture',
  enforce: 'pre',
  transform(_code, id) {
    if (id.endsWith('/src/lib/supabase/account.ts')) return fixtureAccount
  },
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (req.method === 'POST') writes.push(req.url)
      const now = Date.now()
      let payload
      if (req.url === '/peak-api/enter/'+peak.id) {
        assert.equal(req.method, 'POST')
        if(!rejectSignup)registrations++
        // One attempt is genuinely rejected; the other is saved before its acknowledgement fails.
        res.writeHead(rejectSignup?409:503, {'Content-Type':'text/plain; charset=utf-8'})
        return res.end(rejectSignup?'無法確認山峰狀態或資格':'暫時無法取得報名結果')
      } else if (req.url === '/peak-api/status/'+peak.id) {
        reads++
        payload = {enabled:true, used:Number(!!humanMatch), personal:Number(!!humanMatch), personalLimit:0,
          participants:registrations&&!humanMatch?1:0, serverTime:new Date(now+serverClockSkew).toISOString(),
          nextDraw:new Date(drawAt+serverClockSkew).toISOString(), awaitingWorker,
          status:humanMatch??(registrations?'waiting':'idle'),
          matchId:humanMatch?matchId:null,
          turn:humanMatch==='selected'?{seat:'red',active:'red',deadline:new Date(matchDeadline+serverClockSkew).toISOString()}:undefined}
      } else if (req.url === '/pvp/stones') {
        payload = {balance: '0'}
      } else if (req.url === '/pvp/computer-stones') {
        const body=[]
        for await(const chunk of req)body.push(chunk)
        claims.push(JSON.parse(Buffer.concat(body).toString('utf8')))
        // Keep the first response in flight while the browser reloads.
        if(claims.length===1)return
        payload = {amount:1,balance:'4'}
      } else return next()
      res.writeHead(200, {'Content-Type':'application/json'})
      res.end(JSON.stringify(payload))
    })
  },
}
const host = await createServer({
  configFile: false, envDir: false, plugins: [fixture, react()], cacheDir: '.local-ai/peak-computer-cache',
  define: {'import.meta.env.VITE_PEAK_REGISTRATION':'"enabled"', 'import.meta.env.VITE_MARKET_AUCTION':'"closed"',
    'import.meta.env.VITE_WORLD_INCARNATION':'"closed"', 'import.meta.env.VITE_COMPUTER_STONES':JSON.stringify(localRewards?'enabled':'closed')},
  server: {host:'127.0.0.1', port:0, fs:{strict:true, deny:privateFiles}, watch:{ignored:['**/.local-ai/**']}},
})
try {
  await host.listen()
  await withBrowser(async ({cmd, wait, errors}) => {
    const read = async expression => {
      const {result,exceptionDetails} = await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
      if (exceptionDetails) throw Error(exceptionDetails.exception?.description??exceptionDetails.text)
      return result.value
    }
    async function until(expression) {
      for(let attempt=0;attempt<130;attempt++){
        const value = await read(expression)
        if(value) return value
        await wait(100)
      }
      throw Error('Timed out: '+expression+' '+errors.join('\n'))
    }
    async function tap(selector) {
      const point = await until(`(()=>{
        const element=document.querySelector(${JSON.stringify(selector)})
        if(!element||element.disabled||element.hidden)return false
        element.scrollIntoView({block:'nearest'})
        const r=element.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
        return element.contains(document.elementFromPoint(x,y))&&{x,y}
      })()`)
      await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
      await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }
    const turnStatus = '.chess-toolbar [role=status]'
    const viewToggle = 'button[aria-label="俯視視角"]'
    const drawClock = `document.querySelector('[role="timer"][aria-label="真人抽選倒數"]')`
    async function verifyBoardView(view) {
      const pressed = view === 'tactical' ? 'true' : 'false'
      await until(`document.querySelector('.arena-realm')?.dataset.view===${JSON.stringify(view)}&&
        document.querySelector(${JSON.stringify(viewToggle)})?.getAttribute('aria-pressed')===${JSON.stringify(pressed)}`)
    }
    const redTurn = "document.querySelector('.chess-toolbar [role=status]')?.textContent==='紅方行棋'"
    const showMove = (from, to) => `Boolean(document.querySelector('.arena-last-move[data-from="${from}"][data-to="${to}"]'))`
    async function playRed(from, to) {
      await tap(`button.arena-marker.piece[aria-label$=" ${from}"]`)
      await tap(`button[aria-label="移動 ${to}"],button[aria-label="吃子 ${to}"]`)
    }
    await cmd('Page.addScriptToEvaluateOnNewDocument',{source:'window.confirm=()=>true'})
    await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
    await cmd('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2})
    await cmd('Page.navigate',{url:host.resolvedUrls.local[0]+'#world/'+peak.id})
    const signup='button[aria-label="報名此山個人資源戰"]'
    const computerGame="Boolean(document.querySelector('.solo-practice h1')?.textContent.includes('電腦對局'))"
    await tap(signup)
    await until("document.querySelector('.peak-pool [role=alert]')?.textContent.includes('報名或狀態未確認')")
    assert.equal(await read(computerGame),false)
    await tap('.peak-pool .peak-practice button')
    await until(computerGame)
    await verifyBoardView('tactical')
    assert.equal(registrations,0)
    assert.equal(writes.length,1)
    await until("document.querySelector('.solo-practice-queue')?.textContent.includes('此山尚未報名')")
    assert.equal(await read(`Boolean(${drawClock})`),false)
    rejectSignup=false
    await tap('.solo-practice header a')
    await tap(signup)
    await until(computerGame)
    await until("document.querySelector('.solo-practice-queue')?.textContent.includes('已保留真人報名 · 本輪 1 人')")
    const drawSample = await until(`(()=>{const timer=${drawClock}; return timer&&{text:timer.textContent.trim(),now:Date.now()}})()`)
    const drawSeconds = drawSample.text.split(':').reduce((seconds,part)=>seconds*60+Number(part),0)
    assert.ok(Math.abs(drawSeconds-Math.ceil((drawAt-drawSample.now)/1000))<=2,'countdown accounts for the server clock offset')
    const readsWhileWaiting=reads
    await until(`${drawClock}&&${drawClock}.textContent.trim()!==${JSON.stringify(drawSample.text)}`)
    assert.equal(reads,readsWhileWaiting,'the draw countdown never requests status every second')
    assert.equal(registrations,1)
    assert.equal(await read('document.documentElement.scrollWidth'),390)
    await verifyBoardView('tactical')
    await playRed('C10','E8')
    await until("document.querySelector('.chess-toolbar [role=status]')?.textContent==='黑方行棋'")
    await until(`${redTurn}&&Boolean(document.querySelector('.arena-last-move[data-from]:not([data-from="C10"])'))`)
    await tap(viewToggle)
    await verifyBoardView('perspective')
    await tap(viewToggle)
    await verifyBoardView('tactical')
    assert.equal(await read("Boolean(document.querySelector('.arena-marker.piece[aria-label$=\" E8\"]'))"),true)
    await read("Array.from(document.querySelectorAll('.solo-practice-actions button')).find(b=>b.textContent==='重新開局').click()")
    await until(`${redTurn}&&!document.querySelector('.arena-last-move')`)

    // Exercise the opening over several turns, then leave a one-screen cannon capture.
    const game = [
      ['B8','B1','A1','B1'],
      ['H10','G8','H1','G3'],
      ['H8','H4','B3','B7'],
      ['I10','H10','H3','H10'],
      ['F10','E9','H10','E10'],
    ]
    for (const [from,to,replyFrom,replyTo] of game) {
      await playRed(from,to)
      await until(showMove(replyFrom,replyTo))
    }
    assert.equal(await read(`document.querySelector(${JSON.stringify(turnStatus)})?.textContent`),'黑勝 · 吃掉掌門')
    assert.equal(await read("document.querySelectorAll('button.arena-marker').length"),0)
    assert.equal(registrations,1)
    assert.deepEqual(writes,['/peak-api/enter/'+peak.id,'/peak-api/enter/'+peak.id])
    await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:510,deviceScaleFactor:1,mobile:true})
    await read("document.querySelector('.solo-practice').scrollTo(0,1000)")
    await until("document.querySelector('.solo-practice').scrollTop>0")
    await wait(5_100)
    awaitingWorker=true
    await read("window.dispatchEvent(new Event('focus'))")
    await until(`!${drawClock}&&document.querySelector('.solo-practice-queue')?.textContent.includes('已封池，等候本輪抽選結果。')`)
    awaitingWorker=false
    matchDeadline=Date.now()+30_000
    humanMatch='selected'
    const seat = '.peak-seat-notice a[href^="#peak-battle/"]'
    await until(`(()=>{
      const link=document.querySelector(${JSON.stringify(seat)})
      if(!link)return false
      const r=link.getBoundingClientRect(),s=link.closest('.peak-seat-notice').getBoundingClientRect()
      return !!document.querySelector('.peak-seat-notice [role="timer"]')&&s.x>=0&&s.right<=innerWidth&&s.y>=0&&s.bottom<=innerHeight&&
        link.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    })()`)
    const clock="document.querySelector('.peak-seat-notice [role=timer]').textContent"
    const previous=await read(clock),readsAtEntry=reads
    await until(`${clock}!==${JSON.stringify(previous)}`)
    assert.equal(reads,readsAtEntry,'the countdown never requests status every second')
    await tap(seat)
    await until(`location.hash==='#peak-battle/${matchId}' && !document.querySelector('.solo-practice')`)
    humanMatch='finished'
    await read(`location.hash='#battle/computer/${peak.id}'`)
    await until(`document.querySelector('.solo-practice-queue a[href="#peak-battle/${matchId}"]')?.textContent==='查看真人戰果'`)
    if(!localRewards){
      assert.equal(await read("document.querySelector('.solo-practice-actions')?.textContent.includes('首勝獎勵')"),false)
      assert.deepEqual(claims,[])
      assert.deepEqual(errors,[])
      console.log('Verified default overhead view, idle and drawing states, local countdown, automatic recovery, mobile handoff, and disabled cloud reward requests.')
      return
    }
    // Seed the proof from a recorded lawful game to focus this scenario on browser recovery.
    const receiptModule='/src/features/pvp/computerRewardReceipts.ts'
    const receipt=JSON.stringify({matchId:rewardId,moves:victory})
    await read(`import('${receiptModule}').then(m=>m.rememberComputerReward('${player.id}',${receipt}))`)
    await cmd('Page.reload')
    for(let attempt=0;attempt<80&&!claims.length;attempt++)await wait(100)
    assert.equal(claims.length,1,'first claim should be in flight')
    await cmd('Page.reload')
    await until("Array.from(document.querySelectorAll('.solo-practice-queue')).some(p=>p.textContent.includes('目前持有 4 顆'))")
    assert.deepEqual(claims,[JSON.parse(receipt),JSON.parse(receipt)])
    assert.equal(await read(`import('${receiptModule}').then(m=>m.pendingComputerRewards('${player.id}').length)`),0)
    assert.deepEqual(errors,[])
    console.log('Verified rejected signup with manual computer practice, acknowledgement recovery with automatic pairing and no duplicate writes, worker play, mobile seat handoff, and same-ID reward recovery.')
  })
} finally {
  await host.close()
}
