import {useEffect,useMemo,useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {Matrix4,Vector3} from 'three'
export interface MapLabel {key:string;name:string;at:[number,number,number];selected?:boolean;region?:boolean;color?:string;action?:()=>void}
// Render ordinary accessible buttons in one overlay. Prioritize focus, then declutter in screen space.
export function MapLabels({items}:{items:MapLabel[]}){
 const gl=useThree(s=>s.gl)
 const point=useMemo(()=>new Vector3(),[])
 const matrix=useMemo(()=>new Matrix4(),[])
 const previous=useMemo(()=>new Matrix4(),[])
 const viewport=useRef({width:0,height:0,dirty:true})
 type Entry={item:MapLabel;node:HTMLElement;x?:number;y?:number;hidden?:boolean}
 const entries=useRef(new Map<string,Entry>())
 useEffect(()=>{
  const host=gl.domElement.closest('.atlas-viewport')?.querySelector('.map-labels')
  if(!host)return
  const next=new Map<string,Entry>()
  for(const item of items){
   const old=entries.current.get(item.key)
   const entry=old??{item,node:document.createElement(item.action?'button':'span')}
   const {node}=entry
   if(!old||old.item.name!==item.name)node.textContent=item.name
   if(!old||old.item.selected!==item.selected)node.className=item.region?'range-label':'peak-pin'+(item.selected?' focus':'')
   if(old?.item.color!==item.color)node.style.borderColor=item.color??''
   node.onclick=item.action??null
   entry.item=item
   next.set(item.key,entry)
  }
  for(const [key,{node}] of entries.current)if(!next.has(key))node.remove()
  let sibling=host.firstChild
  for(const {node} of next.values()){
   if(sibling!==node)host.insertBefore(node,sibling)
   sibling=node.nextSibling
  }
  entries.current=next
  viewport.current.dirty=true
 },[items,gl])
 useEffect(()=>()=>{for(const {node} of entries.current.values())node.remove();entries.current.clear()},[])
 useFrame(({camera,size})=>{
  const w=size.width,h=size.height,view=viewport.current
  matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  if(!view.dirty&&view.width===w&&view.height===h&&matrix.equals(previous))return
  view.dirty=false;view.width=w;view.height=h;previous.copy(matrix)
  const occupied:{x:number;y:number;w:number;h:number}[]=[]
  for(const entry of entries.current.values()){
   const {item,node}=entry
   point.set(...item.at).applyMatrix4(matrix)
   const x=(point.x+1)*w/2,y=(1-point.y)*h/2
   const width=item.region?19:item.name.length*13+16,height=item.region?item.name.length*17:23
   const hidden=point.z>1||point.z<0||x<0||y<0||x>w||y>h||occupied.some(b=>Math.abs(b.x-x)<(b.w+width)/2+3&&Math.abs(b.y-y)<(b.h+height)/2+3)
   if(entry.hidden!==hidden){node.style.setProperty('visibility',hidden?'hidden':'visible');entry.hidden=hidden}
   if(hidden)continue
   occupied.push({x,y,w:width,h:height})
   const px=Math.round(x*10)/10,py=Math.round(y*10)/10
   if(entry.x!==px||entry.y!==py){
    node.style.setProperty('transform','translate('+px+'px,'+py+'px) translate(-50%,-50%)')
    entry.x=px;entry.y=py
   }
  }
 })
 return null
}
