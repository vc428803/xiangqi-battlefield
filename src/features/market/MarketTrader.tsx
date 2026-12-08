import type {RefObject} from 'react'
import {Group,Vector2} from 'three'
import {traderPosition} from './marketThrow'

export interface TraderRig {
 upper:RefObject<Group|null>
 lower:RefObject<Group|null>
 hand:RefObject<Group|null>
 head:RefObject<Group|null>
}
const cloth='#264d4b', cuffs='#c9a96a', skin='#c9906e', boots='#292d30'
const gown=[ [.35,.22],[.35,.38],[.32,.69],[.275,.98],[.246,1.11],[.30,1.32],[.31,1.43],[.264,1.52],[.15,1.571],[.106,1.58]]
 .map(([r,y])=>new Vector2(r,y))
const shoulderSilk=[[.292,1.36],[.318,1.41],[.268,1.524],[.15,1.577],[.113,1.579]]
 .map(([r,y])=>new Vector2(r,y))

function Palm(){
 return <group rotation={[.13,.18,-.18]}>
  <mesh castShadow scale={[.066,.094,.038]}><sphereGeometry args={[1,12,10]}/><meshStandardMaterial color={skin}/></mesh>
  <mesh position={[-.047,.016,.025]} rotation-z={-.56}>
   <capsuleGeometry args={[.018,.046,4,8]}/><meshStandardMaterial color={skin}/>
  </mesh>
 </group>
}

export function MarketTrader({upper,lower,hand,head}:TraderRig){
 return <group position={traderPosition}>
  {[-.16,.16].map((x,index)=><group key={x} position={[x,.11,index ? .06 : -.02]} rotation-y={index ? .22 : -.14}>
   <mesh castShadow scale={[.116,.105,.18]}><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color={boots} roughness={.8}/></mesh>
   <mesh position={[0,-.067,.025]} scale={[.112,.036,.173]}><sphereGeometry args={[1,12,8]}/><meshStandardMaterial color="#27251f"/></mesh>
  </group>)}
  <group scale={[1,1,.66]}>
   <mesh castShadow><latheGeometry args={[gown,26]}/><meshStandardMaterial color={cloth} roughness={.89}/></mesh>
   <mesh><latheGeometry args={[shoulderSilk,26]}/><meshStandardMaterial color="#adc3a4" roughness={.75}/></mesh>
   <mesh position={[0,1.06,0]}><cylinderGeometry args={[.263,.268,.086,26]}/><meshStandardMaterial color="#58383a"/></mesh>
   <mesh position={[0,.29,0]}><cylinderGeometry args={[.351,.354,.027,26]}/><meshStandardMaterial color={cuffs}/></mesh>
  </group>
  <group position={[.014,.778,.233]} rotation={[.12,0,-.045]}>
   <mesh castShadow><boxGeometry args={[.285,.49,.03]}/><meshStandardMaterial color="#b97a51" roughness={.81}/></mesh>
   {[-.128,.128].map(x=><mesh key={x} position={[x,0,.017]}>
    <boxGeometry args={[.015,.47,.018]}/><meshStandardMaterial color={cuffs}/>
   </mesh>)}
   <mesh position={[0,-.223,.019]}><boxGeometry args={[.267,.022,.016]}/><meshStandardMaterial color={cuffs}/></mesh>
   <mesh position={[0,.246,.038]} scale={[1,1.15,.38]}>
    <sphereGeometry args={[.075,12,10]}/><meshStandardMaterial color="#75ac82" roughness={.24}/>
   </mesh>
  </group>
  {[-1,1].map(sign=><mesh key={sign} position={[sign*.062,1.41,.212]} rotation={[.20,0,sign*.55]}>
   <boxGeometry args={[.066,.31,.020]}/><meshStandardMaterial color={sign===1?'#f4dbaf':'#dbbea1'}/>
  </mesh>)}
  <mesh position={[0,1.58,0]}><cylinderGeometry args={[.087,.10,.165,16]}/><meshStandardMaterial color={skin}/></mesh>
  <group ref={head} position={[0,1.78,0]}>
   <mesh castShadow scale={[.162,.212,.162]}>
    <sphereGeometry args={[1,22,18]}/><meshStandardMaterial color={skin} roughness={.68}/>
   </mesh>
   {[-1,1].map(sign=><group key={sign}>
    <mesh position={[sign*.15,-.028,.018]} scale={[.04,.059,.034]}>
     <sphereGeometry args={[1,10,8]}/><meshStandardMaterial color={skin}/>
    </mesh>
    <mesh position={[sign*.059,.011,.146]} scale={[.031,.012,.012]}>
     <sphereGeometry args={[1,12,8]}/><meshStandardMaterial color="#392c27"/>
    </mesh>
    <mesh position={[sign*.061,.044,.144]} rotation-z={sign*.13}>
     <boxGeometry args={[.053,.013,.012]}/><meshStandardMaterial color="#382b24"/>
    </mesh>
   </group>)}
   <mesh position={[0,-.036,.147]} scale={[.037,.049,.043]}>
    <sphereGeometry args={[1,12,8]}/><meshStandardMaterial color="#ba805f"/>
   </mesh>
   <mesh position={[0,-.094,.135]} scale={[.043,.007,.009]}>
    <sphereGeometry args={[1,12,8]}/><meshStandardMaterial color="#845040"/>
   </mesh>
   <mesh position={[0,.127,-.044]} scale={[.169,.145,.151]}>
    <sphereGeometry args={[1,16,12]}/><meshStandardMaterial color="#253137"/>
   </mesh>
   {[-1,1].map(sign=><mesh key={sign} position={[sign*.138,.03,-.02]} rotation-z={sign*.16} scale={[.062,.142,.119]}>
    <sphereGeometry args={[1,14,10]}/><meshStandardMaterial color="#26343a"/>
   </mesh>)}
   <group position={[0,.264,-.066]}>
    <mesh castShadow scale={[.077,.093,.079]}><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color="#253137"/></mesh>
    <mesh position={[0,-.018,0]}><cylinderGeometry args={[.075,.083,.044,16]}/><meshStandardMaterial color="#bd995a" metalness={.2}/></mesh>
    <mesh position={[.013,.007,.015]} rotation-z={.30}><boxGeometry args={[.29,.024,.024]}/><meshStandardMaterial color="#d3b572"/></mesh>
    <mesh position={[.04,-.14,-.065]} rotation-x={.2}><capsuleGeometry args={[.044,.27,5,10]}/><meshStandardMaterial color="#253137"/></mesh>
   </group>
  </group>
  <group position={[-.36,1.20,.055]} rotation-z={-.22}>
   <mesh castShadow><capsuleGeometry args={[.102,.30,5,12]}/><meshStandardMaterial color={cloth}/></mesh>
   <mesh position={[0,-.17,0]}><cylinderGeometry args={[.101,.095,.072,14]}/><meshStandardMaterial color={cuffs}/></mesh>
   <group position={[.018,-.265,.036]}><Palm/></group>
  </group>
  <group ref={upper}><mesh castShadow><cylinderGeometry args={[.105,.132,1,14]}/><meshStandardMaterial color={cloth}/></mesh></group>
  <group ref={lower}>
   <mesh castShadow><cylinderGeometry args={[.09,.113,1,14]}/><meshStandardMaterial color={cloth}/></mesh>
   <mesh position={[0,.39,0]}><cylinderGeometry args={[.094,.097,.18,14]}/><meshStandardMaterial color={cuffs}/></mesh>
  </group>
  <group ref={hand}><Palm/></group>
 </group>
}
