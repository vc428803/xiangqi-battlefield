import {masonry,stone,edge,type V} from './masonry'
import {randomStream} from '../terrain/map'
export function island(cliffs:number){
  const m=masonry(),rng=randomStream(7101),count=80
  const radii=Array.from({length:count},()=>.97+rng()*.09)
  const rings=[1,1.025,.95,.94,.76,.72,.43,.16,.025].map((s,k)=>radii.map((r,i):V=>{
    const a=i/count*Math.PI*2,x=Math.cos(a),z=Math.sin(a)
    return [Math.sign(x)*Math.pow(Math.abs(x),.43)*5.55*r*s+(rng()-.5)*.18,
      [-.26,-.51,-.81,-1.5,-1.77,-2.75,-3.65,-4.6,-4.9][k]!+(rng()-.5)*(k?.56:.07),
      Math.sign(z)*Math.pow(Math.abs(z),.43)*7.12*r*s+(rng()-.5)*.22]
  }))
  const strata=['#72826d','#8e9386','#687879','#82908e','#556769','#667875','#495c60','#667570']
  rings.forEach((ring,k)=>ring.forEach((p,i)=>{
    const j=(i+1)%count,q=ring[j]!
    if(!k)m.tri([0,-.28,0],q,p,'#778470')
    const next=rings[k+1]
    if(next){m.tri(p,q,next[i]!,strata[k]!);m.tri(q,next[j]!,next[i]!,rng()<.22?'#77817a':strata[k]!)}
  }))
  for(const side of [-1,1]){
    for(const z of [-.39,.39]){
      m.rock([side*5.62,-.45,z],[.47,.45,.25],'#737f7c',z)
      m.rock([side*5.87,-.31,z],[.23,.23,.16],'#9caa9e',z)
    }
    for(let i=0;i<cliffs;i++){
      const z=(rng()-.5)*12.3,x=side*(5.13+rng()*.37),h=.22+rng()*.72
      m.rock([x,-.40-rng()*.52,z],[.36+rng()*.36,h,.33+rng()*.5],i%5?'#778384':'#9a9c8c',rng()*6)
      if(i%4===0)m.rock([x,-.22,z],[.36,.15,.46],'#748063',rng()*6)
    }
    for(let i=0;i<15;i++){
      const z=-5.4+i*.77,x=side*4.71
      if(Math.abs(z)<.55)continue
      m.box([x,.016,z],[.22,.13,.75],edge)
      m.box([x,.15,z],[.10,.12,.72],stone)
      m.rod([x,.05,z-.35],[x,.31,z-.35],.084,.064,edge,8)
      m.rock([x,.32,z-.35],[.086,.066,.086],edge)
    }
  }
  return m.finish()
}
