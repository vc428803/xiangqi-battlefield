import {bridgeLift} from './quality'
import {bridgeWorldX} from '../terrain/strategy'
import {masonry,stone,gold,edge,type Mason,type V} from './masonry'
import {randomStream} from '../terrain/map'

export function lantern(m:Mason,x:number,y:number,z:number,s:number){
  m.box([x,y+.04*s,z],[.25*s,.08*s,.25*s],edge)
  m.rod([x,y+.08*s,z],[x,y+.29*s,z],.073*s,.056*s,stone)
  m.box([x,y+.32*s,z],[.21*s,.065*s,.21*s],gold)
  m.rod([x,y+.35*s,z],[x,y+.53*s,z],.085*s,.094*s,'#ffe2a0',6)
  m.rod([x,y+.53*s,z],[x,y+.64*s,z],.16*s,.03*s,'#4c5c5d',6)
  m.rock([x,y+.65*s,z],[.035*s,.06*s,.035*s],gold)
}
export function waterways(){
  const m=masonry(),rng=randomStream(432)
  for(const x of bridgeWorldX){
    const rise=(z:number)=>bridgeLift(x,z)
    for(let i=0;i<16;i++){
      const a=-.63+i*.079,b=a+.079
      const top=(s:number,z:number):V=>[x+s*.29,rise(z),z]
      m.tri(top(-1,a),top(-1,b),top(1,a),i%2?stone:edge)
      m.tri(top(-1,b),top(1,b),top(1,a),i%2?stone:edge)
      for(const s of [-1,1]){
        const wall=(z:number):V=>[x+s*.29,-.29+.28*Math.sqrt(Math.max(0,1-(z/.49)**2)),z]
        m.tri(top(s,a),top(s,b),wall(a),stone);m.tri(wall(a),top(s,b),wall(b),edge)
        m.rod([x+s*.31,rise(a)+.2,a],[x+s*.31,rise(b)+.2,b],.021,.021,gold,5)
      }
      m.box([x,rise(a)+.002,a],[.054,.005,.034],gold,Math.PI/4)
    }
    for(const s of [-1,1])for(const z of [-.59,-.295,0,.295,.59]){
      m.rod([x+s*.31,rise(z),z],[x+s*.31,rise(z)+.225,z],.043,.033,edge)
      if(!z)lantern(m,x+s*.31,rise(z)+.21,z,.42)
      else m.rock([x+s*.31,rise(z)+.23,z],[.042,.053,.042],gold)
    }
  }
  for(const s of [-1,1])for(let i=0;i<100;i++){
    const x=(i-49.5)*.107
    if(bridgeWorldX.some(b=>Math.abs(x-b)<.4))continue
    m.rock([x,-.115-rng()*.04,s*(.33+rng()*.05)],[.12,.09,.087],i%3?stone:edge,rng()*6)
  }
  return m.finish()
}
