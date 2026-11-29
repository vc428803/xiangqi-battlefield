import {PaintedActors} from '../../game/cultivation/PaintedActors'

// Shared presentation policy for live pieces, capture echoes and the practice gallery.
export const characterArt = {
  ActorBatch: PaintedActors,
  directions: 8,
  paintedGallery: true,
} as const

// Capture opacity belongs to the painted instance, independent of the board snapshot.
export function captureCue(){
  let victim:string|null=null
  const idle={spell:0,hit:0,opacity:1}
  const fading={...idle}
  return {
    begin(id:string){victim=id;fading.opacity=1},
    fade(opacity:number){fading.opacity=opacity},
    clear(){victim=null},
    read:(id:string)=>id===victim?fading:idle,
  }
}
