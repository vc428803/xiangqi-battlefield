import {CylinderGeometry,Quaternion,Vector3,Euler,TorusGeometry} from 'three'
import {createSculptKit} from '../sculptKit'
import type {Faction} from '../pieces'

export type Point=[number,number,number]
export function artisan(faction:Faction){
  const k=createSculptKit(faction,[7,4]),red=faction==='red'
  const c={silk:red?'#963541':'#263546',lining:red?'#5b2033':'#17252f',light:red?'#df9a80':'#8fa6b1',
    jade:red?'#496e65':'#355961',metal:red?'#efc572':'#bdcfd3',hair:'#28242d',skin:'#dba889',paper:'#fff0c6'}
  function segment(color:string,a:Point,b:Point,rA:number,rB=rA,sides=6){
    const start=new Vector3(...a),end=new Vector3(...b),axis=end.clone().sub(start)
    const rot=new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),axis.clone().normalize()))
    k.place(new CylinderGeometry(rB,rA,axis.length(),sides),color,start.lerp(end,.5).toArray(),[1,1,1],[rot.x,rot.y,rot.z])
  }
  function ring(color:string,at:Point,r:number,tube:number,tilt:Point=[0,0,0],sides=24){
    k.place(new TorusGeometry(r,tube,4,sides),color,at,[1,1,1],tilt)
  }
  function cloth(color:string,y:number,height:number,top:number,bottom:number,z=0){
    k.place(new CylinderGeometry(top,bottom,height,10),color,[0,y,z],[1,1,.72],[0,.15,0])
  }
  function head(y:number,longHair=true){
    k.oval(c.skin,[0,y,.015],[.084,.101,.078])
    k.oval(c.hair,[0,y+.043,-.014],[.091,.078,.082])
    k.oval(c.hair,[0,y+.123,-.035],[.053,.051,.05])
    k.taper(c.metal,[0,y+.099,-.034],.04,.045,.014)
    if(longHair)k.oval(c.hair,[0,y-.073,-.064],[.069,.135,.041],[-.23,0,0])
    for(const s of [-1,1]){
      k.box(c.hair,[s*.038,y+.012,.085],[.043,.009,.009],[0,s*.26,s*.13])
      k.box('#422e30',[s*.035,y-.001,.089],[.019,.01,.007])
    }
    k.oval(c.skin,[0,y-.011,.09],[.014,.022,.014])
  }
  function robe(width=.155,hem=.19,base=.085,coat=c.silk){
    const waist=base+.25
    cloth(c.lining,base+.135,.27,.093,hem)
    cloth(coat,base+.155,.25,.095,hem*.99,-.008)
    cloth(c.metal,base+.033,.012,hem*.98,hem)
    cloth(coat,waist+.10,.20,width,.094)
    for(const s of [-1,1]){
      segment(c.light,[s*width*.56,waist+.21,.048],[-s*.035,waist+(s===1?.04:.115),.088],.022,.014,4)
      k.box(c.light,[s*.059,base+.125,.094],[.019,.21,.017],[-.2,0,-s*.17])
    }
    cloth(c.lining,waist+.006,.049,.106,.108)
    k.box(c.metal,[0,waist+.008,.082],[.044,.031,.022])
    return base+.55
  }
  function sleeve(a:Point,b:Point,width=.065,color=c.silk){
    segment(color,a,b,.063,width)
    const wrist:Point=[b[0],b[1]-.012,b[2]+.018]
    segment(c.metal,b,wrist,width,width*.94)
    k.oval(c.skin,[b[0],b[1]-.012,b[2]+.038],[.037,.043,.039])
  }
  function sword(a:Point,b:Point,color='#dce7eb',size=.035){
    const tip=new Vector3(...b),base=new Vector3(...a)
    const at=(t:number):Point=>base.clone().lerp(tip,t).toArray()
    segment(c.lining,a,at(.22),size*.43)
    k.box(c.metal,at(.23),[size*3.6,.022,.028])
    segment(color,at(.24),at(.82),size*.76,size,4)
    segment(color,at(.82),b,size,0,4)
  }
  function pedestal(){
    k.taper(c.lining,[0,.027,0],.374,.353,.054,12)
    k.taper(c.metal,[0,.055,0],.37,.375,.014,12)
    k.taper(c.jade,[0,.073,0],.352,.37,.026,12)
    for(const side of [-1,1])k.box(c.silk,[side*.293,.087,0],[.065,.015,.16],[0,side*.28,0])
  }
  return {...k,c,segment,ring,cloth,head,robe,sleeve,sword,pedestal}
}
export type Artisan=ReturnType<typeof artisan>
