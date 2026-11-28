import {edge,gold,jade,masonry,stone,tile,type Mason,type V} from './masonry'
import {lantern} from './Bridges'

function roof(m:Mason,x:number,y:number,z:number,width:number,depth:number,h:number,tiles:number){
  const point=(face:number,u:number,v:number):V=>{
    const a=face===0?u:face===1?1:face===2?-u:-1,b=face===0?-1:face===1?u:face===2?1:-u
    return [x+a*(width*(1-v)+width*.49*v),y+h*(v*v*.69+v*.31)+.22*h*Math.pow(Math.abs(a*b),4)*(1-v),z+b*depth*(1-v)]
  }
  for(let face=0;face<4;face++){
    const count=face%2?Math.ceil(tiles*.44):tiles
    for(let i=0;i<count;i++){
      const a=i/count*2-1,b=(i+1)/count*2-1
      for(let j=0;j<4;j++){
        const v=j/4,w=(j+1)/4
        const A=point(face,a,v),B=point(face,b,v),C=point(face,b,w),D=point(face,a,w)
        m.tri(A,B,C,tile);m.tri(A,C,D,tile)
        const offset:V=face%2?[.002,.013,.012]:[.012,.013,.002]
        const lip:V=[A[0]+offset[0],A[1]+offset[1],A[2]+offset[2]]
        const lipEnd:V=[D[0]+offset[0],D[1]+offset[1],D[2]+offset[2]]
        m.tri(A,lip,lipEnd,'#73858b');m.tri(A,lipEnd,D,'#586f7c')
        if(!j){m.rod(A,B,.025,.025,gold);m.rod([A[0],A[1]-.062,A[2]],A,.032,.034,'#4a5b5b')}
      }
    }
    const end=point(face,-1,0),tip:V=[x+(end[0]-x)*1.07,end[1]+h*.25,z+(end[2]-z)*1.07]
    m.rod(end,tip,.047,.012,gold)
  }
  m.rod([x-width*.53,y+h,z],[x+width*.53,y+h,z],.036,.036,gold)
  for(const s of [-1,1])m.rod([x+s*width*.52,y+h,z],[x+s*width*.62,y+h+.09,z],.039,.009,gold)
}
function hall(m:Mason,x:number,z:number,s:number,main:boolean,red:boolean,tiles:number){
  const timber=red?'#884638':'#374047',w=main?1.04:.52
  const height=main?1.44:.80
  for(let i=0;i<4;i++)m.box([x,.045*s+i*.064*s,z],[(w*2+.54-i*.12)*s,.088*s,(1.09-i*.105)*s],i%2?stone:edge)
  for(const side of [-1,1])for(const d of [-1,1]){
    const a=x+side*w*.78*s,b=z+d*.262*s
    m.box([a,.31*s,b],[.25*s,.19*s,.25*s],edge)
    m.rod([a,.37*s,b],[a,height*s,b],.097*s,.078*s,main?stone:timber,10)
    for(const t of [.39,height-.14])m.rod([a,t*s,b],[a,(t+.055)*s,b],.11*s,.117*s,gold,8)
    m.box([a,(height-.11)*s,b],[.32*s,.105*s,.23*s],timber)
  }
  m.box([x,(height-.04)*s,z],[2*w*s,.18*s,.64*s],timber)
  roof(m,x,height*s,z,(w+.21)*s,.56*s,.37*s,tiles)
  if(main){
    m.box([x,(height+.29)*s,z],[1.26*s,.23*s,.48*s],stone)
    roof(m,x,(height+.37)*s,z,.96*s,.48*s,.41*s,tiles)
    m.hoop([x,.83*s,z],.45*s,.035*s,gold);m.hoop([x,.83*s,z],.41*s,.016*s,jade)
    for(const side of [-1,1]){
      m.box([x+side*1.46*s,.31*s,z],[.87*s,.60*s,.5*s],stone)
      roof(m,x+side*1.46*s,.61*s,z,.52*s,.40*s,.30*s,tiles)
    }
  }
}
export function mountainHall(){
  const m=masonry()
  hall(m,0,0,1,true,false,5)
  return m.finish()
}
export const sectGates=[{z:-6.26,scale:1.17,red:false},{z:6.40,scale:.77,red:true}]
export function palaces(tiles:number,includeMain=true){
  const m=masonry()
  for(const {z,scale:s,red} of sectGates){
    for(let course=0;course<3;course++){
      m.box([0,-.22+course*.075,z],[8.55-course*.19,.08,1.38-course*.085],course===1?edge:stone)
    }
    if(includeMain)hall(m,0,z,s,true,red,tiles)
    for(const side of [-1,1]){
      hall(m,side*3.78,z*.90,.97,false,red,tiles)
      lantern(m,side*2.67,0,z*.90,.89)
      const x=side*2.54
      m.rod([x,0,z],[x,1.39,z],.036,.023,gold)
      m.box([x,.93,z],[.43,.75,.03],red?'#884638':'#535e60')
      m.box([x,.96,z+.019],[.034,.32,.01],gold)
      m.rod([x-.29,1.33,z],[x+.29,1.33,z],.022,.022,gold)
    }
  }
  return m.finish()
}
