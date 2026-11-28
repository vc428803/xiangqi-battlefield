// Read the pinned OSM PBF one compressed block at a time (OSM-binary fileformat.proto/osmformat.proto).
import fs from 'node:fs'
import {inflateSync} from 'node:zlib'
import {createHash} from 'node:crypto'
const input='.local-ai/world/taiwan-261127.osm.pbf'
const hash=createHash('sha256')
for await(const bytes of fs.createReadStream(input))hash.update(bytes)
if(hash.digest('hex')!=='02542f3fadea3d0d466b42af0e89455e14cc84ac3c190ab6d9082773621858d2')throw Error('Unexpected Taiwan snapshot')
const fd=fs.openSync(input,'r')
const peaks=[]
const signed=n=>(n%2?-(n+1):n)/2
function reader(buf){
 let i=0
 function number(){let v=0,k=1,b;do{b=buf[i++];v+=(b&127)*k;k*=128}while(b>=128);return v}
 function fields(){const f={};while(i<buf.length){const key=number(),wire=key%8,n=Math.floor(key/8)
 if(wire===0)(f[n]??=[]).push(number());else if(wire===2){const size=number();(f[n]??=[]).push(buf.subarray(i,i+size));i+=size}
 else throw Error('PBF wire '+wire)}return f}
 return {number,fields,more:()=>i<buf.length}
}
function read(n){const b=Buffer.alloc(n);let offset=0;while(offset<n){const got=fs.readSync(fd,b,offset,n-offset);if(!got)return null;offset+=got}return b}
while(true){
 const size=read(4);if(!size)break
 const header=reader(read(size.readUInt32BE())).fields(),blob=read(header[3][0])
 if(header[1][0].toString()!=='OSMData')continue
 const compressed=reader(blob).fields(),block=inflateSync(compressed[3][0])
 if(!block.includes(Buffer.from('peak')))continue
 const f=reader(block).fields(),strings=reader(f[1][0]).fields()[1].map(b=>b.toString())
 if(!strings.includes('peak'))continue
 for(const group of f[2]){
 const dense=reader(group).fields()[2]?.[0];if(!dense)continue
 const d=reader(dense).fields();if(!d[10])continue
 const ids=reader(d[1][0]),ys=reader(d[8][0]),xs=reader(d[9][0]),tags=reader(d[10][0])
 let id=0,y=0,x=0
 while(ids.more()){
 id+=signed(ids.number());y+=signed(ys.number());x+=signed(xs.number())
 const t={};while(tags.more()){const key=tags.number();if(!key)break;t[strings[key]]=strings[tags.number()]}
 const meters=Number(t.ele?.replace(/\s*m$/,''))
 if(t.natural!=='peak'||!Number.isFinite(meters)||!t.name)continue
 const name=t['name:zh-Hant']??t['name:zh']??t.name
 const aliases=[t.name,t.alt_name,t['alt_name:zh'],t.loc_name].filter(Boolean).flatMap(n=>n.split(';')).filter(n=>n!==name)
 peaks.push({id:'osm-'+id,name,aliases:[...new Set(aliases)],elevationMeters:meters,
 latitude:((f[19]?.[0]??0)+y*(f[17]?.[0]??100))*1e-9,longitude:((f[20]?.[0]??0)+x*(f[17]?.[0]??100))*1e-9,administrativeAreas:[],qid:t.wikidata})
 }
 }
}
fs.closeSync(fd)
const special=['七星山','新港山','北大武山','大塔山']
const candidates=peaks.filter(p=>p.latitude>=21.85&&p.latitude<=25.36&&p.longitude>=120&&p.longitude<=122.05&&/[\u3400-\u9fff]/.test(p.name)).sort((a,b)=>b.elevationMeters-a.elevationMeters||a.id.localeCompare(b.id))
const unique=candidates.filter((p,i)=>!candidates.slice(0,i).some(q=>q.name===p.name&&Math.hypot(q.latitude-p.latitude,q.longitude-p.longitude)<.002))
const top=unique.filter(p=>!special.includes(p.name)).slice(0,100)
const result=[...top,...special.map(n=>unique.find(p=>p.name===n||p.aliases.includes(n))).filter(p=>p&&!top.includes(p))]
for(const p of result){
 const canonical=({'玉山':'玉山主峰','雪山':'雪山主峰','合歡山':'合歡山主峰','合歡主峰':'合歡山主峰'})[p.name]
 if(canonical){p.aliases.push(p.name);p.name=canonical}
}
fs.writeFileSync('src/features/world/mountains.json',JSON.stringify(result,null,1)+'\n')
console.log(candidates.length, result.length, result.slice(0,8),result.slice(-4))
