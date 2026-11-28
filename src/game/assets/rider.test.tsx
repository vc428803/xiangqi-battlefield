import {Group,MeshStandardMaterial} from 'three'
import {expect,it,vi} from 'vitest'
import {fireEvent,render,renderHook,screen} from '@testing-library/react'
import App from '../../App'
import {useGameStore} from '../../store/gameStore'
import {freshMatch,deploy,deploySkill,submit} from '../commands/round'
import {enlist} from '../commands/unitStats'
import {chargeVisual,riderPose} from './riderPose'
import {ArtContext,assetUrl} from './catalog'
import {assetCache} from './cache'
import {useAsset} from './useAsset'
import {factionMaterial} from './dyes'

vi.mock('@react-three/fiber',async original=>({...await original<typeof import('@react-three/fiber')>(),Canvas:()=>null}))
const pos=(column:number,row:number)=>({column,row})
it.each(['strike','idle','travel'] as const)('matches the engine result for %s without moving the presentation anchor',outcome=>{
  const match=freshMatch('CULTIVATION')
  match.pieces=[
    enlist({id:'rider',faction:'red',type:'HORSE',position:pos(1,5)}),
    enlist({id:'target',faction:'black',type:'CHARIOT',position:pos(4,2)}),
    enlist({id:'blocker',faction:'black',type:'CHARIOT',position:pos(2,0)})]
  const locked=submit(deploySkill(match,'rider',{skillId:'CAVALRY_CHARGE',targetId:'target'},pos(2,3)),'red')
  const black=outcome==='travel'?deploy(locked,'target',pos(5,2)):outcome==='idle'?deploy(locked,'blocker',pos(2,3)):locked
  const result=submit(black,'black'),before=structuredClone(result)
  expect(chargeVisual(result.resolutionResults,'rider')).toBe(outcome)
  expect(chargeVisual(result.resolutionResults,'blocker')).toBe('idle')
  expect(result.pieces[0]?.position).toEqual(outcome==='idle'?pos(1,5):pos(2,3))
  const anchor=new Group(),figure=new Group()
  anchor.add(figure);anchor.position.set(1,0,5)
  riderPose(figure)(1,outcome==='idle'?0:1,outcome==='strike'?1:0)
  expect(figure.position.y).toBeGreaterThan(0)
  expect(anchor.position.toArray()).toEqual([1,0,5])
  expect(result).toEqual(before)
})
it('selects registered LODs, restores the fallback on load failure and shares independent faction dyes',()=>{
  const settings={quality:'standard' as const,master:true,gate:true,detail:1 as const}
  for(const detail of [0,1,2] as const)expect(assetUrl('rider',{...settings,detail})).toBe('/models/cultivation/lod/rider-'+detail+'.glb')
  const silk=new MeshStandardMaterial();silk.name='WindSilk'
  expect(factionMaterial(silk,'red')).toBe(factionMaterial(silk,'red'))
  expect(factionMaterial(silk,'red').color.equals(factionMaterial(silk,'black').color)).toBe(false)
  silk.dispose()
  const read=vi.spyOn(assetCache,'read').mockReturnValue({status:'failed'}),sub=vi.spyOn(assetCache,'subscribe').mockImplementation(()=>()=>{})
  try{
    const hook=renderHook(()=>useAsset('rider'),{wrapper:({children})=><ArtContext.Provider value={settings}>{children}</ArtContext.Provider>})
    expect(hook.result.current).toBeNull();hook.unmount()
  }finally{read.mockRestore();sub.mockRestore()}
})
it('keeps the four rider identities across model, quality, gallery and map changes',()=>{
  useGameStore.getState().restart('CLASSIC_WAR')
  const ui=render(<App/>)
  expect(screen.queryByLabelText('Blender 遁修')).toBeNull()
  fireEvent.change(screen.getByLabelText('對局規則'),{target:{value:'CULTIVATION'}})
  const match=useGameStore.getState().match
  expect(match.pieces.filter(p=>p.type==='HORSE')).toHaveLength(4)
  fireEvent.click(screen.getByLabelText('Blender 遁修'))
  fireEvent.change(screen.getByLabelText('畫質'),{target:{value:'low'}})
  fireEvent.click(screen.getByText('兵種展示'));fireEvent.click(screen.getByText('返回棋盤'))
  fireEvent.change(screen.getByLabelText('地圖'),{target:{value:'classic'}})
  expect(useGameStore.getState().match).toBe(match)
  ui.unmount()
})
