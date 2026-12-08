import {respondIfLimited} from './auth.mjs'
import {hostTraffic,TrafficBusy} from './traffic.mjs'

const marketPath = /^\/market-api\/([^/]+)(?:\/([^/]+))?$/
const endpoints = {
 auction: {method:'GET', auctionId:'optional', allowsQuery:true},
 inventory: {method:'GET', auctionId:'none', allowsQuery:true},
 collection: {method:'GET', auctionId:'optional', allowsQuery:true},
 events: {method:'GET', auctionId:'optional'},
 mine: {method:'GET', auctionId:'none', allowsQuery:true},
 draws: {method:'GET', auctionId:'none', allowsQuery:true},
 'draw-roster': {method:'GET', auctionId:'none', allowsQuery:true},
 'draw-events': {method:'GET', auctionId:'none'},
 create: {method:'POST', auctionId:'none'},
 bid: {method:'POST', auctionId:'required'},
}
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const maxAmount = 1_000_000_000
const listingFields=new Set(['key','itemId','startPrice','days'])
const validId=value=>typeof value==='string'&&uuid.test(value)
const errors = {
 input:'請確認出價或上架資料。', query:'無法辨識拍賣查詢條件。', missing:'找不到這場拍賣。', closed:'這場拍賣已截止。',
 item:'找不到可由你上架的寶物。', listed:'這件寶物已經上架。', self:'賣家不能對自己的寶物出價。',
 draws_unavailable:'此環境尚未啟用山峰抽寶。',
 collection_unavailable:'此環境尚未啟用我的寶物。',
 draw_missing:'此開獎名單尚未揭曉，或你未持有該批靈籤。',
 already_bid:'你已對這件寶物出價。每個帳號在這場拍賣只能出價一次。',
 price:'出價不可低於起標價。', funds:'可用靈石不足。', request:'這筆操作已送出，請重新確認狀態。',
}

function amount(value){
 return Number.isSafeInteger(value) && value >= 1 && value <= maxAmount
}

function matchMarketRequest(url){
 const separator=url.indexOf('?')
 const match=marketPath.exec(separator===-1?url:url.slice(0,separator))
 if(!match)return null
 const [,op,id]=match
 if(!Object.hasOwn(endpoints,op))return null
 const endpoint=endpoints[op]
 if(id&&!validId(id))return null
 if(id&&endpoint.auctionId==='none')return null
 if(!id&&endpoint.auctionId==='required')return null
 if(separator!==-1&&(!endpoint.allowsQuery||id))return null
 return {op,id,method:endpoint.method,query:separator===-1?'':url.slice(separator+1)}
}

function marketSearchQuery(query,allowCategory=false){
 if(query.length>900)throw Error('query')
 const params=new URLSearchParams(query)
 const category=params.get('category')??'active'
 const search=(params.get('q')??'').trim()
 const after=params.get('after')
 if((category!=='active'&&category!=='closed')||search.length>60||
   params.get('q')?.includes('\x00')||(after!==null&&!validId(after))||
   params.size!==['q','after',...(allowCategory?['category']:[])].filter(key=>params.has(key)).length)throw Error('query')
 return {category,search,after}
}

function activityQuery(query){
 if(query.length>100)throw Error('query')
 const params=new URLSearchParams(query)
 const category=params.get('category'),phase=params.get('phase')??'active',after=params.get('after')
 if((category!=='bids'&&category!=='listings')||(phase!=='active'&&phase!=='closed')||
   (after!==null&&!validId(after))||params.size!==['category','phase','after'].filter(key=>params.has(key)).length)
  throw Error('query')
 return {category,phase,after}
}

const mountainId = /^[\w-]{1,100}$/

function drawDirectoryQuery(query){
 if(!query)return null
 const params=new URLSearchParams(query)
 const mountain=params.get('mountain')
 if(query.length>120||params.size!==1||!mountain||!mountainId.test(mountain))throw Error('query')
 return mountain
}

function drawRosterQuery(query){
 if(query.length>160)throw Error('query')
 const params=new URLSearchParams(query)
 const mountain=params.get('mountain'),milestone=params.get('milestone')
 if(params.size!==2||!mountain||!mountainId.test(mountain)||
  !milestone||!/^\d{1,16}$/.test(milestone)||!Number.isSafeInteger(Number(milestone))||Number(milestone)<1)throw Error('query')
 return {mountain,milestone:Number(milestone)}
}

async function readJsonBody(req){
 if(!/^application\/json(?:\s*;.*)?$/i.test(req.headers['content-type']??''))throw Error('input')
 const length = Number(req.headers['content-length'])
 if(!Number.isSafeInteger(length)||length<2||length>512||req.headers['transfer-encoding'])throw Error('input')
 const chunks=[]
 let size=0
 const deadline=setTimeout(()=>req.destroy(),3000)
 try{
  for await (const chunk of req){
   size+=chunk.length
   if(size>length)throw Error('input')
   chunks.push(chunk)
  }
 }finally{clearTimeout(deadline)}
 try{
  const value=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if(value && typeof value==='object' && !Array.isArray(value))return value
 }catch{ /* Return the same input error for all malformed JSON. */ }
 throw Error('input')
}

export function marketRepository(db){
 async function queryValue(sql,args){
  const {rows:[row]}=await db.query(sql,args)
  return row?.value
 }

 return {
  async verifySealedSchema(){
   const ready=await queryValue(`select
    to_regprocedure('dao_market.place_bid(uuid,uuid,uuid,integer)') is not null
    and to_regprocedure('dao_market.listing_items_page(uuid,text,uuid)') is not null
    and to_regprocedure('dao_market.catalog_snapshot(uuid,text,text,uuid)') is not null
    and to_regprocedure('dao_market.my_auctions_page(uuid,text,text,uuid)') is not null
    and to_regprocedure('dao_market.keep_listing_identity()') is not null as value`)
   if(!ready)throw Error('本機拍賣資料庫尚未安裝盲標結構、拍賣讀取函式或上架歸屬限制')
  },
  snapshot(player,id){
   return queryValue('select dao_market.snapshot($1,$2) as value',[player,id??null])
  },
  catalog(player,{category,search,after}){
   return queryValue('select dao_market.catalog_snapshot($1,$2,$3,$4) as value',[player,category,search,after])
  },
  listingItems(player,{search='',after=null}={}){
   return queryValue('select dao_market.listing_items_page($1,$2,$3) as value',[player,search,after])
  },
  async collection(player,{search='',after=null}={},selected=null){
   try{
    return await queryValue('select dao_market.treasure_collection($1,$2,$3,$4) as value',[player,search,after,selected])
   }catch(error){
    if(error?.code==='42883')throw Error('collection_unavailable')
    throw error
   }
  },
  myAuctions(player,{category,phase,after}){
   return queryValue('select dao_market.my_auctions_page($1,$2,$3,$4) as value',[player,category,phase,after])
  },
  async peakDraws(player,mountain=null){
   try{
    return mountain
     ?await queryValue('select dao_market.peak_draw_directory($1,$2) as value',[player,mountain])
     :await queryValue('select dao_market.peak_draw_directory($1) as value',[player])
   }catch(error){
    if(error?.code==='42883')throw Error('draws_unavailable')
    throw error
   }
  },
  async peakDrawRoster(player,{mountain,milestone}){
   try{
    return await queryValue('select dao_market.peak_draw_roster($1,$2,$3) as value',[player,mountain,milestone])
   }catch(error){
    if(error?.code==='42883')throw Error('draws_unavailable')
    throw error
   }
  },
  async create(user,input){
   const {key,itemId,startPrice,days=null}=input
   if(Object.keys(input).some(field=>!listingFields.has(field))||!validId(key)||!validId(itemId)||!amount(startPrice)||
    (days!==null&&(!Number.isSafeInteger(days)||days<1||days>90)))throw Error('input')
   return queryValue('select dao_market.create_listing($1,$2,$3,$4,$5,$6) as value',
    [user.id,user.name,key,itemId,startPrice,days])
  },
  async bid(user,id,input){
   if(!validId(input.key)||!amount(input.amount))throw Error('input')
   return queryValue('select dao_market.place_bid($1,$2,$3,$4) as value',[user.id,id,input.key,input.amount])
  },
  nextDelay(){
   return queryValue('select dao_market.next_due() as value')
  },
  settle(){
   return queryValue('select dao_market.settle_due() as value')
  },
 }
}

export function marketEvents(){
 const clients=new Set()
 const heartbeat=setInterval(()=>{
  for(const client of clients)write(client,': ping\n\n')
 },25000)
 heartbeat.unref()
 function write(client,message){
  if(client.expires<=Date.now()||!client.res.write(message))client.res.end()
 }
 return {
  subscribe(res,user,id,scope='auction'){
   if(clients.size>=64||[...clients].filter(c=>c.player===user.id).length>=2)throw new TrafficBusy(429,10)
   const client={res,id,scope,player:user.id,expires:user.expires}
   res.setHeader('Content-Type','text/event-stream')
   res.setHeader('X-Accel-Buffering','no')
   clients.add(client)
   res.once('close',()=>clients.delete(client))
   write(client,'data: ready\n\n')
  },
  publish(id){
   for(const client of clients)if(client.scope==='auction'&&(!client.id||client.id===id))write(client,'data: changed\n\n')
  },
  publishBid(id,player){
   for(const client of clients){
    if(client.scope!=='auction')continue
    if(client.id===id)write(client,'data: changed\n\n')
    else if(client.player===player)write(client,'data: wallet\n\n')
   }
  },
  publishDraw(){
   for(const client of clients)if(client.scope==='draws')write(client,'data: changed\n\n')
  },
  close(){
   clearInterval(heartbeat)
   for(const {res} of clients)res.end()
   clients.clear()
  },
 }
}

export async function listenPeakDraws(client,publish){
 await client.query('listen dao_peak_draws')
 const receive=event=>{if(event.channel==='dao_peak_draws')publish()}
 client.on('notification',receive)
 return ()=>client.off('notification',receive)
}

export function startMarketWorker(store,publish){
 let timer,running=false,dirty=false,closed=false
 function schedule(ms){
  if(closed)return
  clearTimeout(timer)
  timer=setTimeout(()=>void run(),ms)
  timer.unref()
 }
 async function run(){
  running=true
  let delay=60000
  try{
   for(let i=0;i<8&&!closed;i++){
    const due=await store.nextDelay()
    if(closed)break
    delay=Math.max(250,Math.min(due??60000,60000))
    if(due===null||due>0)break
    const id=await store.settle()
    if(!id)break
    if(!closed)publish(id)
   }
  }catch{
   delay=30000
   if(!closed)console.error('Market deadline check failed')
  }finally{
   running=false
   schedule(dirty?250:delay)
   dirty=false
  }
 }
 schedule(0)
 return {
  wake(){if(running)dirty=true;else schedule(0)},
  close(){closed=true;clearTimeout(timer)},
 }
}

export function marketApi(store,authenticate,events,wake){
 const traffic=hostTraffic(authenticate)

 async function runOperation({op,id,query},req,user){
  switch(op){
   case 'auction': {
    if(!id)return store.catalog(user.id,marketSearchQuery(query,true))
    const snapshot=await store.snapshot(user.id,id)
    if(!snapshot.auction)throw Error('missing')
    return snapshot
   }
   case 'mine':
    return store.myAuctions(user.id,activityQuery(query))
   case 'inventory':
    return store.listingItems(user.id,marketSearchQuery(query))
   case 'collection':
    return store.collection(user.id,marketSearchQuery(query),id)
   case 'draws':
    return store.peakDraws(user.id,drawDirectoryQuery(query))
   case 'draw-roster': {
    const roster=await store.peakDrawRoster(user.id,drawRosterQuery(query))
    if(!roster)throw Error('draw_missing')
    return roster
   }
   case 'create': {
    const created=await store.create(user,await readJsonBody(req))
    wake()
    events.publish(created)
    return {id:created}
   }
   case 'bid':
    if(await store.bid(user,id,await readJsonBody(req)))events.publishBid(id,user.id)
    return {id}
  }
 }

 return async (req,res,next)=>{
  if(!req.url?.startsWith('/market-api/'))return next()
  const route=matchMarketRequest(req.url)
  if(!route){res.statusCode=404;res.end();return}
  if(req.method!==route.method){res.statusCode=405;res.end();return}
  res.setHeader('Cache-Control','no-store, no-transform')
  const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
  if(!token){res.statusCode=401;res.end();return}
  const lane=route.method==='POST'?'write':'read'
  let release
  try{
   // Bound and parse the small body inside the existing HTTP admission slot.
   release=traffic.http(req,lane)
   const user=await authenticate(token,'http')
   if(!user||res.destroyed){res.statusCode=401;res.end();return}
   traffic.player(user.id,lane)
   if(route.op==='events'){events.subscribe(res,user,route.id);return}
   if(route.op==='draw-events'){events.subscribe(res,user,undefined,'draws');return}
   writeJson(res,await runOperation(route,req,user))
  }catch(error){
   if(respondIfLimited(res,error))return
   const code=error?.code==='23505'?'request':error?.message
   const known=Object.hasOwn(errors,code)
   res.statusCode=code==='input'||code==='query'?400:code==='missing'||code==='draw_missing'?404
    :known&&code!=='draws_unavailable'&&code!=='collection_unavailable'?409:503
   writeJson(res,{message:known?errors[code]:'拍賣服務暫時無法確認操作，請稍後重試。'})
  }finally{release?.()}
 }
}

function writeJson(res,value){
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify(value))
}
