import {DynamicDrawUsage,InstancedBufferAttribute,InstancedMesh,Matrix4,MeshStandardMaterial,PlaneGeometry,ShaderMaterial,Sphere,Vector3} from 'three'
import {artisan} from './cultivatorKit'
import {makeTexture} from '../texture'
import {type Anchor,roles,plaqueCell} from './pieceBatch'
import {drawPlaque} from './plaque'
import type {Faction} from '../pieces'

import {width,depth} from '../board'

const capacity=32
function attribute(){return new InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(DynamicDrawUsage)}
export function boardFurniture(){
  const jade=new MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.66,metalness:.12})
  function pedestals(side:Faction){
    const kit=artisan(side);kit.pedestal()
    const mesh=new InstancedMesh(kit.finish(),jade,capacity)
    mesh.boundingSphere=new Sphere(new Vector3(),Math.hypot(width,depth)/2+1)
    mesh.castShadow=true
    return mesh
  }
  const red=pedestals('red'),black=pedestals('black')
  const atlas=makeTexture(1280,400,ctx=>{
    for(const faction of ['red','black'] as const)for(const type of roles){
      const cell=plaqueCell({type,faction})
      ctx.save();ctx.translate(cell%4*320,Math.floor(cell/4)*100)
      drawPlaque(ctx,{type,faction});ctx.restore()
    }
  })
  const labelMaterial=new MeshStandardMaterial({map:atlas,roughness:.78})
  labelMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float plaqueCell;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv=(clamp(vMapUv,vec2(.002,.006),vec2(.998,.994))+vec2(mod(plaqueCell,4.),3.-floor(plaqueCell/4.)))*.25;')
  }
  const cells=attribute(),health=attribute()
  const plates=new PlaneGeometry(.299,.091);plates.setAttribute('plaqueCell',cells)
  const plaques=new InstancedMesh(plates,labelMaterial,capacity)
  const bars=new PlaneGeometry(.52*.79,.1*.79);bars.setAttribute('hp',health)
  const barMaterial=new ShaderMaterial({toneMapped:false,depthWrite:false,transparent:true,
    vertexShader:`attribute float hp; varying float fill; varying vec2 xy;
    void main(){fill=hp;xy=uv;vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,1.02,0.,1.);
    c.xy+=position.xy*length(instanceMatrix[0].xyz);gl_Position=projectionMatrix*c;}`,
    fragmentShader:`varying float fill;varying vec2 xy;
    void main(){if(xy.y<.125||xy.y>.875)discard;
    bool green=xy.y>.22&&xy.y<.78&&xy.x>.023&&xy.x<.023+.954*fill;
    gl_FragColor=vec4(green?vec3(.65,.843,.537):vec3(.275,.216,.173),1.);}`})
  const hp=new InstancedMesh(bars,barMaterial,capacity)
  const meshes=[red,black,plaques,hp]
  for(const mesh of meshes){mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(DynamicDrawUsage)}
  const offset=new Matrix4().makeRotationX(-Math.PI*.39).setPosition(new Vector3(0,.099,.276))
  const matrix=new Matrix4()
  return {red,black,plaques,hp,update(anchors:Iterable<Anchor>,visible:Record<Faction,string[]>){
    red.count=black.count=hp.count=plaques.count=0
    visible.red.length=visible.black.length=0
    for(const {piece,body,health:ratio} of anchors){
      body.updateWorldMatrix(true,false)
      const base=piece.faction==='red'?red:black
      visible[piece.faction].push(piece.id)
      base.setMatrixAt(base.count++,body.matrixWorld)
      cells.setX(plaques.count,plaqueCell(piece))
      plaques.setMatrixAt(plaques.count++,matrix.multiplyMatrices(body.matrixWorld,offset))
      health.setX(hp.count,Math.max(0,Math.min(1,ratio)))
      hp.setMatrixAt(hp.count++,body.matrixWorld)
    }
    for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true
    cells.needsUpdate=health.needsUpdate=true
  },dispose(){
    for(const mesh of meshes){mesh.dispose();mesh.geometry.dispose()}
    jade.dispose();labelMaterial.dispose();barMaterial.dispose();atlas.dispose()
  }}
}
