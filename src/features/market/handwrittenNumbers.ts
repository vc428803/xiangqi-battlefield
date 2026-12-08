type Point=readonly [number,number]

// The points are in brush order, from the first touch to the lifted nib.
const digits:Record<string,readonly (readonly Point[])[]>={
 0:[[[15,3],[8,4],[4,10],[3,20],[7,29],[14,31],[19,25],[21,15],[19,6],[15,3]]],
 1:[[[6,10],[11,6],[15,3],[13,17],[13,29]],[[7,30],[13,29],[19,29]]],
 2:[[[4,10],[7,5],[14,3],[19,6],[19,12],[13,19],[5,28],[12,29],[20,28]]],
 3:[[[5,7],[12,3],[18,5],[19,9],[15,14],[10,16],[16,17],[20,22],[18,28],[11,31],[5,28]]],
 4:[[[15,3],[10,10],[4,21],[11,22],[21,20]],[[17,8],[16,19],[15,31]]],
 5:[[[20,4],[12,3],[7,5],[6,16],[13,14],[19,18],[20,24],[15,29],[9,31],[4,27]]],
 6:[[[18,4],[12,5],[7,11],[4,19],[5,27],[11,31],[17,28],[20,23],[19,18],[14,15],[8,18],[5,22]]],
 7:[[[4,6],[10,4],[20,5],[16,12],[12,21],[10,30]],[[8,17],[17,17]]],
 8:[[[13,15],[7,11],[6,7],[10,3],[16,4],[19,8],[16,13],[8,19],[5,24],[8,29],[15,31],[20,26],[19,21],[13,15]]],
 9:[[[18,16],[13,19],[7,17],[4,12],[6,6],[13,3],[18,6],[20,13],[18,23],[13,29],[9,31]]],
}

type InkPoint={x:number;y:number;distance:number;pressure:number}
type Stroke={points:InkPoint[];distance:number}

function curve(a:number,b:number,c:number,d:number,t:number){
 return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*b-a-3*c+d)))
}

function smooth(path:readonly Point[]):Stroke{
 const points:InkPoint[]=[]
 let distance=0
 for(let i=0;i<path.length-1;i++){
  const a=path[Math.max(0,i-1)]!,b=path[i]!,c=path[i+1]!,d=path[Math.min(path.length-1,i+2)]!
  for(let j=0;j<=5;j++){
   if(i&&j===0)continue
   const t=j/5,x=curve(a[0],b[0],c[0],d[0],t),y=curve(a[1],b[1],c[1],d[1],t)
   const last=points.at(-1)
   if(last)distance+=Math.hypot(x-last.x,y-last.y)
   points.push({x,y,distance,pressure:0})
  }
 }
 for(const point of points){
  const t=point.distance/distance
  point.pressure=(.36+.85*Math.sin(Math.PI*t)**.58)*(1+.19*Math.sin(t*13.3))
 }
 return {points,distance}
}

const glyphs=new Map(Object.entries(digits).map(([digit,paths])=>{
 const strokes=paths.map(smooth)
 return [digit,{strokes,length:strokes.reduce((sum,stroke)=>sum+stroke.distance,0)}]
}))

export interface InkDigit {digit:string;starts:number}

export function reviseInk(prior:readonly InkDigit[],value:string,now:number,animate:boolean):InkDigit[]{
 let prefix=0,suffix=0
 while(prefix<prior.length&&prior[prefix]!.digit===value[prefix])prefix++
 while(suffix<prior.length-prefix&&suffix<value.length-prefix&&
  prior[prior.length-1-suffix]!.digit===value[value.length-1-suffix])suffix++
 return Array.from(value,(digit,index)=>{
  if(index<prefix)return prior[index]!
  if(index>=value.length-suffix)return prior[prior.length-(value.length-index)]!
  return {digit,starts:animate?now+Math.min(6,index-prefix)*48:-Infinity}
 })
}

const strokeDuration=365
export function inkProgress(digit:InkDigit,now:number){
 const t=Math.max(0,Math.min(1,(now-digit.starts)/strokeDuration))
 return 1-(1-t)**1.42
}

export function paintDigit(ctx:CanvasRenderingContext2D,digit:string,progress:number){
 const glyph=glyphs.get(digit)
 if(!glyph||progress<=0)return
 let remaining=glyph.length*progress
 for(const {points,distance} of glyph.strokes){
  if(remaining<=0)break
  let nib=points[0]!
  for(let i=1;i<points.length;i++){
   const a=points[i-1]!,b=points[i]!
   const t=Math.min(1,(remaining-a.distance)/(b.distance-a.distance))
   ctx.lineWidth=(a.pressure+b.pressure)*1.22
   ctx.beginPath();ctx.moveTo(a.x,a.y)
   nib=t===1?b:{...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
   ctx.lineTo(nib.x,nib.y);ctx.stroke()
   if(t<1)break
  }
  if(progress<1&&remaining<=distance){
   ctx.fillStyle='#623021'
   ctx.beginPath();ctx.arc(nib.x,nib.y,Math.max(.55,nib.pressure*.77),0,Math.PI*2);ctx.fill()
   return nib
  }
  remaining-=distance
 }
}
