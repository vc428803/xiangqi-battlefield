import {randomStream} from '../terrain/map'
import {masonry,jade,type Mason,type V} from './masonry'


function canopy(m:Mason,p:V,s:number,peach:boolean,rng:()=>number,leaves:number){
  const colors=peach?['#d8bfc6','#e2c9c9','#c4aab0','#ebd3cc']:['#344b3b','#495c43','#52694a','#6b7951']
  for(let i=0;i<leaves;i++){
    const a=rng()*6.28,r=Math.sqrt(rng())*s
    const x=p[0]+Math.cos(a)*r,y=p[1]+(.32-r/s*.23+rng()*.15)*s,z=p[2]+Math.sin(a)*r*.65
    const width=s*(peach?.26:.41),height=s*(peach?.24:.125)
    const crown:V=[x,y+height,z],root:V=[x,y-height*.5,z]
    for(let n=0;n<7;n++){
      const f=a+n*.898,g=f+.898
      const A:V=[x+width*Math.cos(f),y+s*.033*Math.sin(3*f),z+width*.72*Math.sin(f)]
      const B:V=[x+width*Math.cos(g),y+s*.033*Math.sin(3*g),z+width*.72*Math.sin(g)]
      m.tri(crown,B,A,colors[(i+Number(n===3))%4]!);m.tri(root,A,B,colors[i%3]!)
      if(!peach)m.tri(A,[A[0]+s*.085*Math.cos(f),A[1]-.035*s,A[2]+s*.085*Math.sin(f)],crown,colors[n%4]!)
    }
  }
}
function tree(m:Mason,x:number,z:number,s:number,peach:boolean,seed:number,leaves:number){
  const rng=randomStream(seed),wood=peach?'#725b58':'#5b5548',dir=Math.sign(x)
  const point=(a:number,b:number,c:number):V=>[x+a*s*dir,b*s-.19,z+c*s]
  const trunk=[point(0,0,0),point(-.12,.39,.07),point(.14,.65,.05),point(.26,.97,-.01),point(.09,1.24,-.07)]
  for(let i=1;i<trunk.length;i++)m.rod(trunk[i-1]!,trunk[i]!,(.16-i*.021)*s,(.14-i*.021)*s,wood)
  for(let i=0;i<8;i++){
    const a=i*2.37+rng()*.5,reach=(1-i*.054)*s,base=trunk[1+Math.floor(i/3)]!
    const elbow:V=[base[0]+Math.cos(a)*reach*.58,base[1]+s*.16,base[2]+Math.sin(a)*reach*.42]
    const tip:V=[elbow[0]+Math.cos(a)*reach*.34,elbow[1]+s*(.16+rng()*.18),elbow[2]+Math.sin(a)*reach*.28]
    m.rod(base,elbow,.064*s,.042*s,wood);m.rod(elbow,tip,.043*s,.019*s,wood)
    canopy(m,tip,.47*s,peach,rng,leaves)
  }
  canopy(m,trunk[4]!,.46*s,peach,rng,leaves)
}
export function gardens(leaves:number){
  const m=masonry()
  const sites=[[-5.12,-4.65,1.02],[5.14,-4.52,.83],[-5.27,2.54,.76],[5.38,2.90,.84],[-4.65,5.71,.79],[5.12,-1.82,.76]]
  sites.forEach(([x,z,s],i)=>tree(m,x!,z!,s!,i===1 || i===4 || i===5,834+i,leaves))
  for(const side of [-1,1])for(let i=0;i<3;i++){
    const x=side*(4.99+i*.22),z=side*3.47+i*.14,h=i===1?.88:.51
    m.rod([x,-.15,z],[x,.56*h,z],.122,.13,jade,5);m.rod([x,.56*h,z],[x,h,z],.13,0,'#a6e7df',5)
  }
  return m.finish()
}
