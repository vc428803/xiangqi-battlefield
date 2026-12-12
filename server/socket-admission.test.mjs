// @vitest-environment node
import {once} from 'node:events'
import {createServer} from 'node:http'
import {expect,it,vi} from 'vitest'
import {WebSocket} from 'ws'
import {attachArena} from './socket.mjs'

const code='1111111111111111'
const validUser=id=>({id,expires:Date.now()+60_000})
const fixtureRooms={
 nextDeadline:()=>null,
 restore:id=>id==='returning'?code:undefined,
 snapshot:(id,room)=>{
  if(id!=='returning'||room!==code)throw Error('無此對局權限')
  return {code,side:'red',phase:'playing',state:{actionSequence:1}}
 },
}

async function withArena(options,run,authenticate=async id=>validUser(id)){
 const host=createServer(),peers=[]
 const stop=attachArena(host,fixtureRooms,authenticate,{
  ...options,sourceAddress:req=>req.headers['x-fixture-network'],
 })
 async function open(source){
  const peer=new WebSocket('ws://127.0.0.1:'+host.address().port+'/pvp/socket',{headers:{'x-fixture-network':source}})
  peers.push(peer)
  await once(peer,'open')
  return peer
 }
 try{
  host.listen(0,'127.0.0.1')
  await once(host,'listening')
  await run(open)
 }finally{
  stop()
  for(const peer of peers)peer.terminate()
  await new Promise(done=>host.close(done))
 }
}

function authenticatePeer(peer,token,resumeCode){
 const message=once(peer,'message').then(([bytes])=>JSON.parse(bytes.toString()))
 peer.send(JSON.stringify({type:'auth',token,view:'board-v1',resumeCode}))
 return message
}

async function closePeer(peer){
 const closed=once(peer,'close')
 peer.close()
 await closed
}

it('separates authenticated clients from pending slots and caps each pending source',async()=>{
 await withArena({maxClients:1,maxPending:2,maxPendingPerSource:1},async open=>{
  const player=await open('first')
  expect(await authenticatePeer(player,'player')).toEqual({type:'snapshot',room:null})

  const first=await open('first')
  await expect(open('first')).rejects.toThrow('429')
  await open('second')
  await expect(open('third')).rejects.toThrow('503')
  expect(player.readyState).toBe(WebSocket.OPEN)

  await closePeer(first)
  await expect(open('third')).resolves.toBeInstanceOf(WebSocket)
 })
})

it('expires an unverified connection, frees its slot and ignores a late verification',async()=>{
 let finish
 const held=new Promise(resolve=>{finish=resolve})
 const identify=vi.fn(token=>token==='slow'?held:Promise.resolve(validUser(token)))
 await withArena({maxClients:1,maxPending:1,maxPendingPerSource:1,authTimeout:200},async open=>{
  const expired=await open('same')
  const closed=once(expired,'close')
  expired.send(JSON.stringify({type:'auth',token:'slow'}))
  await closed
  expect(identify).toHaveBeenCalledWith('slow','socket','same')

  const next=await open('same')
  finish(validUser('slow'))
  expect(await authenticatePeer(next,'next')).toEqual({type:'snapshot',room:null})
 },identify)
})

it('admits a verified match participant to the reconnect reserve while denying unsupported resume requests',async()=>{
 await withArena({maxClients:2,reconnectReserve:1},async open=>{
  const first=await open('regular')
  await authenticatePeer(first,'regular')

  const outsider=await open('regular')
  const rejected=once(outsider,'close')
  outsider.send(JSON.stringify({type:'auth',token:'outsider',resumeCode:code}))
  expect((await rejected)[0]).toBe(1013)

  const returning=await open('returning')
  expect(await authenticatePeer(returning,'returning',code)).toMatchObject({
   type:'snapshot',room:{code,phase:'playing',side:'red',state:{actionSequence:1}},
  })

  const extra=await open('another')
  const atCapacity=once(extra,'close')
  extra.send(JSON.stringify({type:'auth',token:'returning',resumeCode:code}))
  expect((await atCapacity)[0]).toBe(1013)
  expect(first.readyState).toBe(WebSocket.OPEN)
 })
})
