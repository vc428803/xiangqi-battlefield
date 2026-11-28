import {bridgeWorldX,river} from './strategy'

interface TerrainLayout {
  width: number
  depth: number
  channel: number
  waterY: number
  seed: number
  bridges: readonly number[]
  forts: readonly number[]
  groves: readonly (readonly [number,number])[]
}

export const valley: TerrainLayout = {
  width: 12.6, depth: 13.6, channel: .78, waterY: -.16,
  bridges: bridgeWorldX, forts: [-5.95, 5.95], seed: 4137,
  groves: [[-5.4,-4.6],[5.45,-3.5],[-5.35,2.9],[5.35,4.5]],
} as const

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
type Vector = [number,number,number]
export type Shape = 'block' | 'stone' | 'spire' | 'roof' | 'post'
export interface Prop { shape: Shape; color: string; at: Vector; size: Vector; yaw: number }

export function valleyProps(map = valley) {
  const items: Prop[] = []
  const random = randomStream(map.seed)
  function add(shape: Shape,color: string,at: Vector,size: Vector,yaw = 0) {
    items.push({shape,color,at,size,yaw})
  }
  function bridge(x: number) {
    for (const offset of [-.22,.22]) {
      add('block','#67472d',[x+offset,-.09,0],[.085,.18,1.28])
      add('block','#af8251',[x+offset,.19,0],[.04,.05,1.27])
      for (const z of [-.57,0,.57]) add('post','#755236',[x+offset,.04,z],[.07,.42,.07])
    }
    for(let i=-4;i<=4;i++) add('block',i%2 ? '#b99664':'#c3a579',[x,.025,i*.14],[river.halfWidth*2,.07,.132])
  }
  function fortress(z: number) {
    const cloth = z > 0 ? '#a33a2a' : '#263d4c'
    for(const side of [-1,1]) {
      add('block','#837f70',[side*1.42,.265,z],[1.68,.53,.32])
      for(let i=0;i<6;i++) add('block','#aca697',[side*(.68+i*.28),.59,z],[.16,.13,.32])
      const x = side*2.48
      add('block','#696f69',[x,.34,z],[.64,.68,.58])
      for (const a of [-.22,.22]) for(const b of [-.19,.19])
        add('post','#693f30',[x+a,.83,z+b],[.075,.36,.075])
      add('roof','#364943',[x,1.08,z],[.99,.36,.95],Math.PI/4)
      add('block','#a78f69',[x,1.28,z],[.41,.055,.075])
      add('block','#7a776b',[side*.48,.38,z],[.25,.76,.52])
      add('post','#66503c',[side*2.98,.6,z],[.045,1.2,.045])
      add('block',cloth,[side*2.98+.18,.99,z],[.37,.31,.035])
    }
    add('block',cloth,[0,.81,z],[1.24,.22,.54])
    add('roof','#344842',[0,1.04,z],[1.96,.33,1.12],Math.PI/4)
    add('block','#ae9269',[0,1.22,z],[.8,.05,.065])
  }
  map.bridges.forEach(bridge)
  map.forts.forEach(fortress)
  for(const [cx,cz] of map.groves) {
    add('stone','#708264',[cx,-.07,cz],[1.5,.94,2.0],random())
    for(let i=0;i<13;i++) {
      const x=cx+(random()-.5)*1.25, z=cz+(random()-.5)*2.15
      const h=.48+random()*.59
      add('post','#5d4c36',[x,h*.30,z],[.085,h*.60,.085])
      if(i%4===0) add('stone','#728851',[x,h*.64,z],[.48,h*.69,.43])
      else {
        add('spire','#355d49',[x,h*.54,z],[.49,h*.75,.49])
        add('spire','#527956',[x,h*.79,z],[.36,h*.7,.36])
      }
    }
  }
  for(const side of [-1,1]) for(let i=0;i<46;i++) {
    const x=(random()-.5)*map.width*.98
    if(map.bridges.some(b=>Math.abs(x-b)<.35)) continue
    const s=.07+random()*.18
    add('stone',i%2?'#8a9386':'#6f807a',[x,-.105,side*(.34+random()*.07)],[s*1.4,s,s],random()*6)
  }
  for(let i=0;i<95;i++) {
    const x=(4.6+random()*1.5)*(i%2?1:-1), z=(random()-.5)*12.8
    if(Math.abs(z)<.65) continue
    add('spire','#8b985a',[x,.08,z],[.10,.2,.08],random()*6)
    add('spire','#788953',[x+.05,.055,z],[.08,.14,.07])
  }
  return items
}
