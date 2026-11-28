import {useLayoutEffect} from 'react'
import {useThree} from '@react-three/fiber'
import {type Scene,type WebGLRenderer,AgXToneMapping,Fog,Mesh,MeshStandardMaterial,PMREMGenerator,SRGBColorSpace} from 'three'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
import {shadowLayer} from '../../src/game/assets/lod'

function installLighting(gl:WebGLRenderer,scene:Scene,gallery:boolean){
    const room=new RoomEnvironment(),baker=new PMREMGenerator(gl),map=baker.fromScene(room,.045)
    room.dispose();baker.dispose()
    const old={env:scene.environment,intensity:scene.environmentIntensity,fog:scene.fog,tone:gl.toneMapping,exposure:gl.toneMappingExposure,space:gl.outputColorSpace}
    scene.environment=map.texture;scene.environmentIntensity=gallery?.44:.33
    if(!gallery)scene.fog=new Fog('#afbcc0',17, 42)
    gl.outputColorSpace=SRGBColorSpace;gl.toneMapping=AgXToneMapping;gl.toneMappingExposure=1.08
    const changed:MeshStandardMaterial[]=[]
    scene.traverse(o=>{if(o instanceof Mesh && o.material instanceof MeshStandardMaterial && o.material.bumpMap && o.material.roughnessMap){
      const m=o.material;changed.push(m);m.roughness=.77;m.bumpScale=.018;m.color.set('#d7dfd8')
    }})
    return ()=>{changed.forEach(m=>{m.roughness=.96;m.bumpScale=.011;m.color.set('#ffffff')});scene.environment=old.env;scene.environmentIntensity=old.intensity;scene.fog=old.fog;gl.toneMapping=old.tone;gl.toneMappingExposure=old.exposure;gl.outputColorSpace=old.space;map.dispose()}
}
export function ArtLight({gallery}:{gallery:boolean}){
  const {gl,scene}=useThree()
  useLayoutEffect(()=>installLighting(gl,scene,gallery),[gl,scene,gallery])
  return <><hemisphereLight args={['#e1ebf5','#827c6a',1.18]}/><directionalLight position={[-5,8,5]} intensity={2.35} color="#ffe7c5" castShadow shadow-mapSize={[2048,2048]} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-normalBias={.007} shadow-bias={-.00016} onUpdate={o=>o.shadow.camera.layers.enable(shadowLayer)}/>
    <directionalLight position={[3,4,-5]} intensity={.78} color="#cee4ff"/></>
}
