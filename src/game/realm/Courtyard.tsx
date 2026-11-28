import {useMemo,useEffect} from 'react'
import {makeTexture} from '../texture'
import {randomStream} from '../terrain/map'
import {positions,toWorld} from '../board'
import {terrainAt} from '../terrain/strategy'
const width=9.64,depth=5.65,gap=.72
function paving(sign:number,debug:boolean,hints:boolean){
  const unit=118,center=sign*(gap+depth)/2
  return makeTexture(Math.round(width*unit),Math.round(depth*unit),ctx=>{
    const rng=randomStream(sign+993),w=ctx.canvas.width,h=ctx.canvas.height
    ctx.fillStyle='#606b69';ctx.fillRect(0,0,w,h)
    for(let j=-1;j<h/78;j++)for(let i=-1;i<w/108;i++){
      const x=i*108+(j%2)*54,y=j*78,c=Math.floor(125+rng()*19)
      ctx.fillStyle='rgb('+c+','+(c+12)+','+(c+14)+')';ctx.fillRect(x+1,y+1,107,77)
      ctx.fillStyle='#aebbb9';ctx.fillRect(x+1,y+1,106,1)
      ctx.strokeStyle='rgba(69,83,81,.28)';ctx.lineWidth=.7;ctx.beginPath()
      ctx.moveTo(x+30,y);ctx.lineTo(x+31+rng()*8,y+9);ctx.lineTo(x+39,y+12+rng()*10);ctx.stroke()
    }
    for(let i=0;i<27000;i++){ctx.fillStyle=i%2?'rgba(42,63,58,.066)':'rgba(245,236,207,.10)'
      ctx.beginPath();ctx.ellipse(rng()*w,rng()*h,.3+rng()*7, .3+rng()*2,-.52,0,Math.PI*2);ctx.fill()}
    ctx.scale(unit,unit);ctx.translate(width/2,depth/2-center)
    const circle=(r:number)=>{ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke()}
    ctx.strokeStyle='#e2c990';ctx.fillStyle='#d2b47c';ctx.lineWidth=.012
    function medallion(x:number,z:number,r:number,full:boolean){
      ctx.save();ctx.translate(x,z);circle(r);circle(r*.88)
      if(full){
        for(let i=0;i<8;i++){for(let j=0;j<3;j++){const y=-r*(.65+j*.075);ctx.fillRect(-r*.16,y,r*.13,.022);ctx.fillRect(-r*.015,y,i%2?r*.18:r*.15,.022)}ctx.rotate(Math.PI/4)}
        const t=r*.43;circle(t);ctx.beginPath();ctx.arc(0,0,t,-Math.PI/2,Math.PI/2)
        ctx.arc(0,t/2,t/2,Math.PI/2,-Math.PI/2);ctx.arc(0,-t/2,t/2,Math.PI/2,-Math.PI/2,true);ctx.fill()
        for(const s of [-1,1]){ctx.fillStyle=s<0?'#d2b47c':'#87908a';ctx.beginPath();ctx.arc(0,s*t/2,t*.12,0,7);ctx.fill()}
      }
      ctx.restore()
    }
    ctx.globalAlpha=.95;medallion(0,sign*2.4,.79,true)
    function line(x:number,z:number,a:number,b:number){ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(a,b);ctx.stroke()}
    for(const p of positions){const [x,,z]=toWorld(p);if(z*sign<=0)continue
      if(p.column===0)line(-4,z,4,z)
      if(Math.abs(z)===.5)line(x,z,x,sign*4.5)
      medallion(x,z,.072,false)
      if(hints && terrainAt(p)!=='PLAIN'){
        ctx.textAlign='center';ctx.font='.15px serif';ctx.fillText(({FOREST:'林',HIGHLAND:'岳',FORTRESS:'闕',ROAD:'道',PLAIN:''})[terrainAt(p)],x+.21,z-.17)
      }
      if(debug){ctx.fillStyle='#273e3d';ctx.font='bold .15px sans-serif';ctx.fillText(p.column+','+p.row,x+.12,z+.28);ctx.fillStyle='#d2b47c'}
    }
    line(-1,sign*4.5,1,sign*2.5);line(1,sign*4.5,-1,sign*2.5)
    for(const x of [-4.54,4.54]){line(x,sign*.39,x,sign*5.65);line(x+.045,sign*.39,x+.045,sign*5.65)}
  })
}
function surfaceRelief(){
  const rng=randomStream(713)
  return makeTexture(512,512,ctx=>{
    ctx.fillStyle='#cdcdcd';ctx.fillRect(0,0,512,512)
    for(let i=0;i<7000;i++){
      const value=Math.floor(132+rng()*95)
      ctx.fillStyle='rgb('+value+','+value+','+value+')'
      ctx.fillRect(rng()*512,rng()*512,1+rng()*3,1)
    }
  })
}
export function Courtyard({debug,hints}:{debug:boolean;hints:boolean}){
  const relief=useMemo(()=>surfaceRelief(),[])
  useEffect(()=>()=>relief.dispose(),[relief])
  const maps=useMemo(()=>[-1,1].map(s=>paving(s,debug,hints)),[debug,hints])
  useEffect(()=>()=>maps.forEach(t=>t.dispose()),[maps])
  return <>{maps.map((map,i)=><group key={i} position={[0,0,(i*2-1)*(gap+depth)/2]}>
    <mesh position={[0,-.15,0]} receiveShadow><boxGeometry args={[width,.29,depth]}/><meshStandardMaterial color="#96a098"/></mesh>
    <mesh rotation={[-Math.PI/2,0,0]} receiveShadow><planeGeometry args={[width,depth]}/><meshStandardMaterial map={map} bumpMap={relief} bumpScale={.011} roughnessMap={relief} roughness={.96}/></mesh>
  </group>)}</>
}
