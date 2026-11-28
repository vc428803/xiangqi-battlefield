import {render,screen,fireEvent} from '@testing-library/react'
import {expect,it,vi} from 'vitest'
import {Group,Mesh,MeshStandardMaterial} from 'three'
import {cultivatorModel} from '../cultivation/cultivatorModels'
import App from '../../App'
import {useGameStore} from '../../store/gameStore'
import {ArtContext,assetUrl} from './catalog'
import {assetCache,instantiate} from './cache'
import {advisorPose} from './advisorPose'
import {useAsset} from './useAsset'

vi.mock('@react-three/fiber',async original=>({...await original<typeof import('@react-three/fiber')>(),Canvas:()=>null}))
const settings={gate:true,master:true,quality:'standard' as const}

it('registers the same scholar for board and gallery and supports the original appearance',()=>{
  const original=cultivatorModel('ADVISOR','red')
  expect(original.base).toBeTruthy()
  original.base?.dispose();original.body.dispose();original.ornament?.dispose()
  for(const detail of [0,1,2] as const){
    expect(assetUrl('advisor',{...settings,detail})).toBe('/models/cultivation/lod/advisor-'+detail+'.glb')
    expect(assetUrl('advisor',{...settings,detail,advisor:false})).toBeNull()
  }
  expect(assetUrl('advisor',{...settings,detail:1,legacy:true})).toBeNull()
})

it('keeps scholar geometry shared and returns each seal to idle independently after breaking',()=>{
  const source=new Group(),wheel=new Group(),seals=new Group()
  const gem=new MeshStandardMaterial(),silk=new MeshStandardMaterial()
  gem.name='SealLight';silk.name='ScholarBrocade'
  const stone=new Mesh(undefined,gem),robe=new Mesh(undefined,silk)
  wheel.name='DivinationWheel';seals.name='PaperSeals'
  wheel.add(stone);source.add(wheel,seals,robe)
  const red=instantiate(source,'red'),black=instantiate(source,'black')
  const redStone=red.object.getObjectByProperty('name','DivinationWheel')!.children[0] as typeof stone
  const blackStone=black.object.children[0]!.children[0] as typeof stone
  expect(redStone.geometry).toBe(blackStone.geometry)
  expect((red.object.children[2] as typeof robe).material.color.getHex()).not.toBe((black.object.children[2] as typeof robe).material.color.getHex())
  const pose=advisorPose(red.object)
  pose(0,true)
  expect(redStone.material.emissiveIntensity).toBeGreaterThan(blackStone.material.emissiveIntensity)
  expect(red.object.children[1]!.position.y).toBeGreaterThan(0)
  pose(0,false)
  expect(redStone.material.emissiveIntensity).toBe(.55)
  expect(red.object.children[1]!.position.y).toBe(0)
  red.dispose();black.dispose();gem.dispose();silk.dispose();stone.geometry.dispose();robe.geometry.dispose()
})

it('falls back after a failed scholar GLB request',()=>{
  const read=vi.spyOn(assetCache,'read').mockReturnValue({status:'failed'})
  const subscribe=vi.spyOn(assetCache,'subscribe').mockImplementation(()=>()=>{})
  function Probe(){return <span>{useAsset('advisor')?'GLB':'原版陣法師'}</span>}
  try{
    const ui=render(<ArtContext.Provider value={{...settings,detail:1}}><Probe/></ArtContext.Provider>)
    expect(screen.getByText('原版陣法師')).toBeTruthy()
    ui.unmount()
  }finally{read.mockRestore();subscribe.mockRestore()}
})

it('isolates scholar comparison, quality and gallery controls from match state',()=>{
  useGameStore.getState().restart('CLASSIC_WAR')
  const ui=render(<App/>)
  expect(screen.queryByLabelText('Blender 陣法師')).toBeNull()
  fireEvent.change(screen.getByLabelText('對局規則'),{target:{value:'CULTIVATION'}})
  const match=useGameStore.getState().match
  fireEvent.click(screen.getByLabelText('Blender 陣法師'))
  fireEvent.change(screen.getByLabelText('畫質'),{target:{value:'low'}})
  fireEvent.click(screen.getByText('兵種展示'));fireEvent.click(screen.getByText('返回棋盤'))
  expect(useGameStore.getState().match).toBe(match)
  ui.unmount()
})
