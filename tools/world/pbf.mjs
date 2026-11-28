import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {inflateSync} from 'node:zlib'

const input='.local-ai/world/taiwan-261127.osm.pbf'
export async function verifySnapshot(){
 const hash=createHash('sha256')
 for await(const bytes of fs.createReadStream(input))hash.update(bytes)
 if(hash.digest('hex')!=='02542f3fadea3d0d466b42af0e89455e14cc84ac3c190ab6d9082773621858d2')throw Error('Unexpected Taiwan snapshot')
}
export const signed=n=>(n%2?-(n+1):n)/2
export function reader(buf){
 let i=0
 function number(){let v=0,k=1,b;do{b=buf[i++];v+=(b&127)*k;k*=128}while(b>=128);return v}
 function fields(){const f={};while(i<buf.length){const key=number(),wire=key%8,n=Math.floor(key/8)
 if(wire===0)(f[n]??=[]).push(number());else if(wire===2){const size=number();(f[n]??=[]).push(buf.subarray(i,i+size));i+=size}
 else throw Error('PBF wire '+wire)}return f}
 return {number,fields,more:()=>i<buf.length}
}

export function* blocks(){
 const fd=fs.openSync(input,'r')
 function read(n){const b=Buffer.alloc(n);let offset=0;while(offset<n){const got=fs.readSync(fd,b,offset,n-offset);if(!got)return null;offset+=got}return b}

 try{while(true){
  const size=read(4);if(!size)break
  const header=reader(read(size.readUInt32BE())).fields(),blob=read(header[3][0])
  if(header[1][0].toString()==='OSMData')yield inflateSync(reader(blob).fields()[3][0])
 }}finally{fs.closeSync(fd)}
}
