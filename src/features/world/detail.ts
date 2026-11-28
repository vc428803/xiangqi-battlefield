import manifest from './detail.json'
import {grid,heightAt} from './geo'

export type WindowSpec=typeof manifest[number]
export type WindowData=WindowSpec & {heights:Int16Array}
export const dx=(grid.east-grid.west)/(grid.cols-1), dy=(grid.north-grid.south)/(grid.rows-1)
export const inside=(w:WindowSpec,u:number,v:number)=>u>=w.col && u<=w.col+w.span && v>=w.row && v<=w.row+w.span
export function windowsFor(lon:number,lat:number,level:number){
 const u=(lon-grid.west)/dx,v=(grid.north-lat)/dy
 const region=manifest.filter(w=>w.level==='region'&&inside(w,u,v)).sort((a,b)=>Math.hypot(u-a.col-a.span/2,v-a.row-a.span/2)-Math.hypot(u-b.col-b.span/2,v-b.row-b.span/2))[0]
 return region && level>0 ? manifest.filter(w=>w.id===region.id&&(w.level==='region'||level===2&&inside(w,u,v))) : []
}
export function surface(data:Int16Array,windows:readonly WindowData[],lon:number,lat:number){
 const u=(lon-grid.west)/dx,v=(grid.north-lat)/dy
 let h=heightAt(data,lon,lat)
 for(const w of windows){
  if(!inside(w,u,v))continue
  const x=(u-w.col)*w.sub,y=(v-w.row)*w.sub,n=w.span*w.sub
  const i=Math.min(n-1,Math.floor(x)),j=Math.min(n-1,Math.floor(y)),s=x-i,t=y-j
  const k=j*(n+1)+i,a=w.heights
  const top=a[k]!*(1-s)+a[k+1]!*s,bottom=a[k+n+1]!*(1-s)+a[k+n+2]!*s
  const feather=Math.min(1,Math.max(0,Math.min(x,y,n-x,n-y)/w.sub))
  h+=(top*(1-t)+bottom*t-h)*feather
 }
 return h
}
export async function loadWindow(w:WindowSpec,signal:AbortSignal):Promise<WindowData>{
 const r=await fetch('/world/detail/'+w.file,{signal})
 if(!r.ok)throw Error(w.file)
 const b=await r.arrayBuffer()
 if(b.byteLength!==2*(w.span*w.sub+1)**2)throw Error('Invalid elevation window')
 return {...w,heights:new Int16Array(b)}
}
