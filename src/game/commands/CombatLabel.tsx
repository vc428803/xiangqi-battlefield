import { useEffect,useMemo } from 'react'
import { makeTexture } from '../texture'

// Sprites face the viewer without mounting a second React root in the DOM.
export function CombatLabel({ratio,text}:{ratio?:number;text?:string}) {
  const map=useMemo(()=>makeTexture(128,32,ctx=>{
    if(text) {
      ctx.font='bold 30px sans-serif';ctx.textAlign='center';ctx.lineWidth=4
      ctx.strokeStyle='#673828';ctx.strokeText(text,64,26)
      ctx.fillStyle='#ffe7a1';ctx.fillText(text,64,26)
    } else {
      ctx.fillStyle='#46372c';ctx.fillRect(0,4,128,24)
      ctx.fillStyle='#a6d789';ctx.fillRect(3,7,122*(ratio??1),18)
    }
  }),[ratio,text])
  useEffect(()=>()=>map.dispose(),[map])
  return <sprite scale={text?[1.8,.52,1]:[.52,.1,1]} raycast={()=>{}}>
    <spriteMaterial map={map} transparent depthWrite={false} toneMapped={false}/>
  </sprite>
}
