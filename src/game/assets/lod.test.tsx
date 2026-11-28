import {act,render,screen} from '@testing-library/react'
import {expect,it,vi} from 'vitest'
import {Group,Mesh} from 'three'
import {boardLevel,shadowLayer,type DetailLevel} from './lod'
import {ArtContext,assetUrl} from './catalog'
import {assetCache,instantiate} from './cache'
import {useAsset} from './useAsset'
import {useGameStore} from '../../store/gameStore'

it('uses a distance band with different enter and exit thresholds',()=>{
  expect(boardLevel(6,'high',1)).toBe(0)
  expect(boardLevel(8,'high',0)).toBe(0)
  expect(boardLevel(8,'high',1)).toBe(1)
  expect(boardLevel(10,'high',0)).toBe(1)
  expect(boardLevel(26,'standard',1)).toBe(2)
  expect(boardLevel(23,'standard',2)).toBe(2)
  expect(boardLevel(20,'standard',2)).toBe(1)
  expect(boardLevel(5,'standard',1)).toBe(1)
  expect(boardLevel(5,'low',0)).toBe(2)
})
it('resolves Gallery detail independently of board quality and honours manual fallback',()=>{
  expect(assetUrl('master',{quality:'low',gate:true,master:true,detail:0})).toContain('/master-0.glb')
  expect(assetUrl('gate',{quality:'low',gate:true,master:true,detail:2})).toContain('/gate-2.glb')
  expect(assetUrl('gate',{quality:'high',gate:false,master:true,detail:0})).toBeNull()
})
it('casts only the hull and excludes it from the visible camera and picking',()=>{
  const source=new Group(),visible=new Mesh(),hull=new Mesh()
  visible.name='Appearance';hull.name='ShadowProxy';source.add(visible,hull)
  const result=instantiate(source)
  const model=result.object.getObjectByName('Appearance')!,shadow=result.object.getObjectByName('ShadowProxy')!
  expect(model.castShadow).toBe(false);expect(model.receiveShadow).toBe(true)
  expect(shadow.castShadow).toBe(true);expect(shadow.layers.isEnabled(0)).toBe(false)
  expect(shadow.layers.isEnabled(shadowLayer)).toBe(true)
  expect(hull.layers.isEnabled(0)).toBe(true)
  result.dispose();visible.geometry.dispose();hull.geometry.dispose()
})
it('holds the displayed LOD until its replacement is ready without writing match state',()=>{
  const before=useGameStore.getState().match
  const oldMesh=new Group(),newMesh=new Group()
  oldMesh.name='棋盤';newMesh.name='近景'
  const ready={status:'ready' as const,scene:oldMesh},next={status:'ready' as const,scene:newMesh}
  const loading={status:'loading' as const}
  let completed=false
  const listeners=new Set<()=>void>()
  const read=vi.spyOn(assetCache,'read').mockImplementation(url=>url?.endsWith('-1.glb')?ready:completed && url?next:loading)
  const sub=vi.spyOn(assetCache,'subscribe').mockImplementation((_url,fn)=>{listeners.add(fn);return ()=>{listeners.delete(fn)}})
  function Probe(){return <span>{useAsset('master')?.name??'備援'}</span>}
  const view=(detail:DetailLevel,master=true)=><ArtContext.Provider value={{quality:'high',master,gate:true,detail}}><Probe/></ArtContext.Provider>
  try {
    const ui=render(view(1));expect(screen.getByText('棋盤')).toBeTruthy()
    ui.rerender(view(0));expect(screen.getByText('棋盤')).toBeTruthy()
    act(()=>{completed=true;listeners.forEach(fn=>fn())})
    expect(screen.getByText('近景')).toBeTruthy()
    ui.rerender(view(0,false));expect(screen.getByText('備援')).toBeTruthy()
    ui.unmount();expect(listeners.size).toBe(0)
    expect(useGameStore.getState().match).toBe(before)
  }finally{read.mockRestore();sub.mockRestore()}
})
