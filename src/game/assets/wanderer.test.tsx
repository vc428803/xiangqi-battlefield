import {isValidElement,type ReactNode} from 'react'
import {render,screen,fireEvent,renderHook} from '@testing-library/react'
import {expect,it,vi} from 'vitest'
import {Mesh,MeshStandardMaterial} from 'three'
import App from '../../App'
import {useGameStore} from '../../store/gameStore'
import {ArtContext,assetUrl} from './catalog'
import {assetCache,instantiate} from './cache'
import {useAsset} from './useAsset'
import {freshMatch,deploySkill,submit} from '../commands/round'
import {SkillEffects} from '../commands/SkillEffects'

vi.mock('@react-three/fiber',async original=>({...await original<typeof import('@react-three/fiber')>(),Canvas:()=>null}))
const art={quality:'standard' as const,master:true,gate:true,wanderer:true}

it('retains separate identities for ten pieces and shares dyes until the source is released',()=>{
  const m=freshMatch('CULTIVATION'),before=structuredClone(m)
  const material=new MeshStandardMaterial();material.name='Hemp'
  const source=new Mesh(undefined,material),army=m.pieces.filter(p=>p.type==='SOLDIER')
  const visuals=army.map(p=>instantiate(source,p.faction))
  const models=visuals.map(v=>v.object as typeof source)
  expect(new Set(models).size).toBe(10)
  expect(new Set(models.map(o=>o.geometry)).size).toBe(1)
  expect(new Set(models.map(o=>o.material)).size).toBe(2)
  models.forEach((o,i)=>o.position.set(i,0,i))
  expect(models.map(o=>o.position.x)).toEqual(army.map((_,i)=>i))
  const dye=models[0]!.material,dispose=vi.spyOn(dye,'dispose')
  visuals.forEach(v=>v.dispose())
  expect(dispose).not.toHaveBeenCalled()
  material.dispose();source.geometry.dispose()
  expect(dispose).toHaveBeenCalledOnce()
  expect(m).toEqual(before)
})

it('selects the same asset family in Gallery and on the board, with a procedural fallback',()=>{
  for(const detail of [0,1,2] as const)expect(assetUrl('wanderer',{...art,detail})).toBe('/models/cultivation/lod/wanderer-'+detail+'.glb')
  expect(assetUrl('wanderer',{...art,detail:1,wanderer:false})).toBeNull()
  const read=vi.spyOn(assetCache,'read').mockReturnValue({status:'failed'})
  const sub=vi.spyOn(assetCache,'subscribe').mockImplementation(()=>()=>{})
  try{
    const ui=renderHook(()=>useAsset('wanderer'),{wrapper:({children})=><ArtContext.Provider value={{...art,detail:2}}>{children}</ArtContext.Provider>})
    expect(ui.result.current).toBeNull()
    ui.unmount()
  }finally{read.mockRestore();sub.mockRestore()}
})

it('switches art and detail independently of match data and restricts the new controls to cultivation',()=>{
  useGameStore.getState().restart('CLASSIC_WAR')
  const ui=render(<App/>)
  expect(screen.queryByLabelText('Blender 散修')).toBeNull()
  fireEvent.change(screen.getByLabelText('對局規則'),{target:{value:'CULTIVATION'}})
  const m=useGameStore.getState().match
  fireEvent.click(screen.getByLabelText('Blender 散修'))
  fireEvent.change(screen.getByLabelText('畫質'),{target:{value:'low'}})
  fireEvent.click(screen.getByText('兵種展示'));fireEvent.click(screen.getByText('返回棋盤'))
  expect(useGameStore.getState().match).toBe(m)
  ui.unmount()
})

it('attaches the extra ward ring only to the resolved caster in cultivation',()=>{
  const m=freshMatch('CULTIVATION'),soldiers=m.pieces.filter(p=>p.type==='SOLDIER' && p.faction==='red')
  const piece=soldiers[0]!,order=deploySkill(m,piece.id,{skillId:'DEFENSIVE_FORMATION'})
  const match=submit(submit(order,'red'),'black')
  useGameStore.setState({match})
  const own=renderHook(()=>SkillEffects({piece})),other=renderHook(()=>SkillEffects({piece:soldiers[1]!}))
  function pulses(node:unknown){
    if(!isValidElement<{children:ReactNode[]}>(node))throw Error('Expected skill effects group')
    return node.props.children.filter(child=>isValidElement<{robeWard:boolean}>(child) && child.props.robeWard)
  }
  expect(pulses(own.result.current)).toHaveLength(1)
  expect(pulses(other.result.current)).toHaveLength(0)
  own.unmount();other.unmount();useGameStore.getState().restart()
})
