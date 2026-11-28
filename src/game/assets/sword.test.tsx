import {renderHook} from '@testing-library/react'
import {Group,MeshStandardMaterial} from 'three'
import {it,expect,vi} from 'vitest'
import {factionMaterial} from './dyes'
import {swordPose,swordStrike} from './swordPose'
import {assetUrl,ArtContext} from './catalog'
import {assetCache} from './cache'
import {useAsset} from './useAsset'
import type {Result} from '../commands/round'

it('keeps flight anchors independent and arms only the caster of a successful armor break',()=>{
  const root=new Group()
  for(const name of ['LeftFlight','RightFlight']){const blade=new Group();blade.name=name;root.add(blade)}
  const copy=root.clone(true),pose=swordPose(copy)
  pose(0,1)
  expect(copy.children[0]!.rotation.z).toBe(-copy.children[1]!.rotation.z)
  expect(root.children[0]!.position.y).toBe(0)
  pose(0,0)
  expect(copy.children[0]!.position.y).toBe(0)
  const pos={column:0,row:0}
  const result:Result={order:{id:'o',pieceId:'c',faction:'red',roundNumber:1,from:pos,to:pos,type:'SKILL',skillId:'ARMOR_BREAK',targetId:'d'},error:null}
  expect(swordStrike([result],'c')).toBe(true)
  expect(swordStrike([result],'d')).toBe(false)
  expect(swordStrike([{...result,error:'blocked'}],'c')).toBe(false)
})
it('shares each faction dye and uses the procedural figure on failed sword loads',()=>{
  const silk=new MeshStandardMaterial();silk.name='BladeSilk'
  expect(factionMaterial(silk,'red')).toBe(factionMaterial(silk,'red'))
  expect(factionMaterial(silk,'red').color.equals(factionMaterial(silk,'black').color)).toBe(false)
  silk.dispose()
  const settings={master:true,gate:true,quality:'standard' as const,detail:1 as const}
  for(const detail of [0,1,2] as const)expect(assetUrl('sword',{...settings,detail})).toContain('sword-'+detail+'.glb')
  expect(assetUrl('sword',{...settings,sword:false})).toBeNull()
  const read=vi.spyOn(assetCache,'read').mockReturnValue({status:'failed'}),subscribe=vi.spyOn(assetCache,'subscribe').mockImplementation(()=>()=>{})
  try{
    const hook=renderHook(()=>useAsset('sword'),{wrapper:({children})=><ArtContext.Provider value={settings}>{children}</ArtContext.Provider>})
    expect(hook.result.current).toBeNull()
    hook.unmount()
  }finally{read.mockRestore();subscribe.mockRestore()}
})
