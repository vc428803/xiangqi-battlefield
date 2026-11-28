// Derive selected rivers from the same Taiwan ODbL snapshot as the peak catalogue.
import fs from 'node:fs'
import {blocks,reader,signed,verifySnapshot} from './pbf.mjs'
await verifySnapshot()
function scan(visit){for(const block of blocks())visit(reader(block).fields())}
const ways=[],coords=new Map(),names=new Set(['濁水溪','大甲溪','高屏溪','秀姑巒溪','卑南溪','淡水河','曾文溪','花蓮溪','蘭陽溪'])
scan(block=>{
 const strings=reader(block[1][0]).fields()[1].map(s=>s.toString())
 if(!strings.includes('waterway'))return
 for(const group of block[2])for(const raw of reader(group).fields()[3]??[]){
  const w=reader(raw).fields();if(!w[2]||!w[3]||!w[8])continue
  const keys=reader(w[2][0]),vals=reader(w[3][0]),tags={}
  while(keys.more())tags[strings[keys.number()]]=strings[vals.number()]
  if(tags.waterway!=='river'||!names.has(tags.name))continue
  const refs=reader(w[8][0]),ids=[];let id=0
  while(refs.more()){id+=signed(refs.number());ids.push(id);coords.set(id,null)}
  ways.push({name:tags.name,ids})
 }
})
scan(block=>{
 for(const group of block[2]){
  const dense=reader(group).fields()[2]?.[0];if(!dense)continue
  const d=reader(dense).fields(),ids=reader(d[1][0]),ys=reader(d[8][0]),xs=reader(d[9][0]);let id=0,y=0,x=0
  while(ids.more()){
   id+=signed(ids.number());y+=signed(ys.number());x+=signed(xs.number())
   if(coords.has(id))coords.set(id,[x,y].map((n,i)=>+(((block[i?19:20]?.[0]??0)+n*(block[17]?.[0]??100))*1e-9).toFixed(5)))
  }
 }
})
const result=ways.map(({name,ids})=>{
 let last;const line=[]
 for(let i=0;i<ids.length;i++){const pt=coords.get(ids[i]);if(!pt)continue
 if(!last||i===ids.length-1||Math.hypot(pt[0]-last[0],pt[1]-last[1])>.003){line.push(pt);last=pt}}
 return {name,line}
}).filter(w=>w.line.length>=2)
fs.writeFileSync('src/features/world/rivers.json',JSON.stringify(result)+'\n')
console.log(result.length,[...new Set(result.map(r=>r.name))])
