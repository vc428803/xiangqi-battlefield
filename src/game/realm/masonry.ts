import {BoxGeometry,BufferGeometry,Color,CylinderGeometry,DodecahedronGeometry,Euler,Float32BufferAttribute,Matrix4,Quaternion,TorusGeometry,Vector3} from 'three'
export type V=[number,number,number]
export const stone='#84928f',edge='#b8b9aa',gold='#d2b47c',tile='#4b6471',jade='#78dad8'
export function masonry(){
  const vertices:number[]=[],colors:number[]=[], gilding:number[]=[]
  function tri(a:V,b:V,c:V,tint:string){
    vertices.push(...a,...b,...c)
    const col=new Color(tint)
    for(let i=0;i<3;i++){colors.push(col.r,col.g,col.b);gilding.push(tint===gold?1:0)}
  }
  function shape(g:BufferGeometry,color:string,at:V,scale:V,rotation=new Quaternion()){
    const matrix=new Matrix4().compose(new Vector3(...at),rotation,new Vector3(...scale))
    const pos=g.getAttribute('position'),v=new Vector3(),col=new Color(color)
    for(let i=0;i<(g.index?.count??pos.count);i++){
      v.fromBufferAttribute(pos,g.index?g.index.getX(i):i).applyMatrix4(matrix)
      vertices.push(v.x,v.y,v.z);colors.push(col.r,col.g,col.b);gilding.push(color===gold?1:0)
    }
    g.dispose()
  }
  function box(at:V,size:V,c:string,yaw=0){shape(new BoxGeometry(),c,at,size,new Quaternion().setFromEuler(new Euler(0,yaw,0)))}
  function rod(a:V,b:V,r:number,t:number,c:string,n=7){
    const start=new Vector3(...a),end=new Vector3(...b),d=end.clone().sub(start)
    shape(new CylinderGeometry(t,r,d.length(),n),c,start.lerp(end,.5).toArray(),[1,1,1],new Quaternion().setFromUnitVectors(new Vector3(0,1,0),d.normalize()))
  }
  function rock(at:V,size:V,c:string,angle=0){shape(new DodecahedronGeometry(1),c,at,size,new Quaternion().setFromEuler(new Euler(.15,angle,.23)))}
  function hoop(at:V,r:number,wire:number,c:string,flat=false){shape(new TorusGeometry(r,wire,5,40),c,at,[1,1,1],new Quaternion().setFromEuler(new Euler(flat?Math.PI/2:0,0,0)))}
  function finish(){
    const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(vertices,3));g.setAttribute('color',new Float32BufferAttribute(colors,3));g.setAttribute('gilding',new Float32BufferAttribute(gilding,1));g.computeVertexNormals();return g
  }
  return {tri,box,rod,rock,hoop,finish}
}
export type Mason=ReturnType<typeof masonry>
