import {useEffect,useMemo,useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {Vector3} from 'three'
export interface MapLabel {key:string;name:string;at:[number,number,number];selected?:boolean;region?:boolean;color?:string;action?:()=>void}
// Render ordinary accessible buttons in one overlay. Prioritize focus, then declutter in screen space.
export function MapLabels({items}:{items:MapLabel[]}){
 const {gl,camera}=useThree()
 const point=useMemo(()=>new Vector3(),[])
 const entries=useRef<{item:MapLabel;node:HTMLElement}[]>([])
 useEffect(()=>{const current=items.map(item=>{
  const node=document.createElement(item.action?'button':'span')
  node.className=item.region?'range-label':'peak-pin'+(item.selected?' focus':'')
  node.textContent=item.name
  if(item.action)node.onclick=item.action
  if(item.color)node.style.borderColor=item.color
  return {item,node}
 })
 entries.current=current
 const host=gl.domElement.closest('.atlas-viewport')?.querySelector('.map-labels')
  for(const {node} of current)host?.appendChild(node)
  return ()=>{for(const {node} of current)node.remove()}
 },[items,gl])
 useFrame(()=>{
  const w=gl.domElement.clientWidth,h=gl.domElement.clientHeight
  const occupied:{x:number;y:number;w:number;h:number}[]=[]
  for(const {item,node} of entries.current){
   point.set(...item.at).project(camera)
   const x=(point.x+1)*w/2,y=(1-point.y)*h/2
   const width=item.region?19:item.name.length*13+16,height=item.region?item.name.length*17:23
   const hidden=point.z>1||point.z<0||x<0||y<0||x>w||y>h||occupied.some(b=>Math.abs(b.x-x)<(b.w+width)/2+3&&Math.abs(b.y-y)<(b.h+height)/2+3)
   node.style.setProperty('visibility',hidden?'hidden':'visible')
   if(!hidden){occupied.push({x,y,w:width,h:height});node.style.setProperty('transform','translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-50%)')}
  }
 })
 return null
}
