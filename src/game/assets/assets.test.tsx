import {expect,it,vi} from 'vitest'
import {BoxGeometry,Group,Mesh,MeshStandardMaterial} from 'three'
import {render,screen,fireEvent} from '@testing-library/react'
import App from '../../App'
import {useGameStore} from '../../store/gameStore'
import {assetUrl,type ArtSettings} from './catalog'
import {createAssetCache,instantiate} from './cache'
import {useAsset} from './useAsset'

vi.mock('@react-three/fiber',async original=>({...await original<typeof import('@react-three/fiber')>(),Canvas:()=>null}))
const art:ArtSettings={quality:'standard',gate:true,master:true}
it('registers distinct LOD files for either view and bypasses disabled assets',()=>{
  expect(assetUrl('master',art)).toBe('/models/cultivation/master-standard.glb')
  expect(assetUrl('gate',{...art,quality:'high'})).toBe('/models/cultivation/gate-high.glb')
  expect(assetUrl('master',{...art,quality:'low'})).toBeNull()
  expect(assetUrl('gate',{...art,gate:false})).toBeNull()
})
it('shares an in-flight load and releases only after the last consumer leaves',async()=>{
  vi.useFakeTimers()
  try {
    const scene=new Group(),mesh=new Mesh(new BoxGeometry(),new MeshStandardMaterial())
    scene.add(mesh)
    const dispose=vi.spyOn(mesh.geometry,'dispose'),load=vi.fn(()=>Promise.resolve(scene))
    const c=createAssetCache(load),a=c.subscribe('gate',()=>{}),b=c.subscribe('gate',()=>{})
    expect(c.read('gate').status).toBe('loading')
    await vi.advanceTimersByTimeAsync(0)
    expect(c.read('gate')).toEqual({status:'ready',scene});expect(load).toHaveBeenCalledTimes(1)
    a();await vi.advanceTimersByTimeAsync(4000);expect(dispose).not.toHaveBeenCalled()
    b();await vi.advanceTimersByTimeAsync(4000);expect(dispose).toHaveBeenCalledOnce()
  } finally {vi.useRealTimers()}
})
it('renders the procedural fallback while loading and after decoder failure',async()=>{
  const {assetCache}=await import('./cache')
  const read=vi.spyOn(assetCache,'read').mockReturnValue({status:'loading'})
  const subscribe=vi.spyOn(assetCache,'subscribe').mockImplementation(()=>()=>{})
  function Probe(){return <span>{useAsset('master')?'GLB':'程序化'}</span>}
  try {
    const ui=render(<Probe/>)
    expect(screen.getByText('程序化')).toBeTruthy()
    read.mockReturnValue({status:'failed'});ui.rerender(<Probe/>)
    expect(screen.getByText('程序化')).toBeTruthy()
    const c=createAssetCache(()=>Promise.reject(Error('decode')))
    const off=c.subscribe('broken',()=>{})
    await vi.waitFor(()=>expect(c.read('broken').status).toBe('failed'));off()
  } finally {read.mockRestore();subscribe.mockRestore()}
})
it('isolates faction cloth and transforms while sharing the source geometry',()=>{
  const m=new MeshStandardMaterial();m.name='FactionSilk'
  const mesh=new Mesh(new BoxGeometry(),m)
  const red=instantiate(mesh,'red'),black=instantiate(mesh,'black')
  const a=red.object as typeof mesh,b=black.object as typeof mesh
  expect(a.geometry).toBe(b.geometry);expect(a.material.color.getHex()).not.toBe(b.material.color.getHex())
  a.position.x=9;expect(b.position.x).toBe(0);expect(m.color.getHex()).toBe(0xffffff)
  red.dispose();black.dispose();mesh.geometry.dispose();m.dispose()
})
it('keeps match identity across model switches, quality and the Gallery',()=>{
  useGameStore.getState().restart('CLASSIC_WAR')
  render(<App/>);expect(screen.queryByText('美術比較')).toBeNull()
  fireEvent.change(screen.getByLabelText('對局規則'),{target:{value:'CULTIVATION'}})
  const match=useGameStore.getState().match
  fireEvent.click(screen.getByLabelText('Blender 掌門'));fireEvent.click(screen.getByLabelText('Blender 山門'))
  fireEvent.change(screen.getByLabelText('畫質'),{target:{value:'high'}})
  fireEvent.click(screen.getByText('兵種展示'));fireEvent.click(screen.getByText('返回棋盤'))
  expect(useGameStore.getState().match).toBe(match)
})
