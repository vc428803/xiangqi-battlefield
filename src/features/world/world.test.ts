import {describe,it,expect,vi} from 'vitest'
import {Vector3} from 'three'
import {anchor,grid,heightAt,project,unproject,visualHeight} from './geo'
import {mountains,sects,search,owner,encounter} from './catalog'
import {fly,flightFrom} from './flight'
import {freshMatch} from '../../game/commands/round'

const {readFileSync}=await vi.importActual<{readFileSync:(path:string)=>Uint8Array}>('node:fs')
const file=readFileSync('public/world/taiwan.i16')
const dem=new Int16Array(file.buffer,file.byteOffset,file.byteLength/2)
const jade=search('玉山主峰')[0]!,east=search('玉山東峰')[0]!,north=search('七星山')[0]!
describe('offline Taiwan atlas',()=>{
 it('retains stable unique peak, territory and source identities',()=>{
  for(const key of ['id','territoryId','source'] as const)expect(new Set(mountains.map(p=>p[key])).size).toBe(mountains.length)
 })
 it('orders the named OSM summits by elevation and keeps regional examples outside the ranking',()=>{
  const ranked=mountains.filter(p=>p.elevationRank!==null)
  expect(ranked).toHaveLength(100);expect(ranked.map(p=>p.elevationMeters)).toEqual(ranked.map(p=>p.elevationMeters).sort((a,b)=>b-a))
  expect(mountains.slice(100).map(p=>p.name).sort()).toEqual(['七星山','大塔山','北大武山','新港山'].sort())
  expect(jade.elevationRank).toBe(1);expect(north.elevationRank).toBeNull()
 })
 it('resolves names, nearby summits, aliases and ranges without conflating identities',()=>{
  expect(search('天壘峰')).toContain(east);expect(search('玉山')).toEqual(expect.arrayContaining([jade,east]))
  expect(search('大屯火山群')).toContain(north);expect(search('不存在的峰')).toHaveLength(0)
  expect(search('玉山主峰',[jade,{...east,name:jade.name}]).map(p=>p.id)).toEqual([jade.id,east.id])
 })
 it('projects east and north in the correct directions and reverses every catalog point',()=>{
  expect(project(121.1,24).x).toBeGreaterThan(project(121,24).x)
  expect(project(121,25).z).toBeLessThan(project(121,24).z)
  for(const p of mountains){expect(p.longitude).toBeGreaterThan(grid.west);expect(p.latitude).toBeLessThan(grid.north)
   const {x,z}=project(p.longitude,p.latitude),back=unproject(x,z)
   expect(back.longitude).toBeCloseTo(p.longitude,9);expect(back.latitude).toBeCloseTo(p.latitude,9)}
 })
 it('anchors symbols to the real DEM, retaining survey height independently',()=>{
  expect(dem.length).toBe(grid.cols*grid.rows)
  for(const p of mountains){const h=heightAt(dem,p.longitude,p.latitude)
   expect(h).toBeGreaterThan(600);expect(anchor(dem,p.longitude,p.latitude)[1]).toBe(visualHeight(h))}
  expect(jade.elevationMeters).toBe(3952)
 })
 it('interpolates the actual raster rather than substituting the recorded summit elevation',()=>{
  const x=100,y=200,lon=grid.west+(x+.5)*(grid.east-grid.west)/(grid.cols-1),lat=grid.north-(y+.5)*(grid.north-grid.south)/(grid.rows-1)
  const mean=[0,1,grid.cols,grid.cols+1].reduce((s,k)=>s+dem[y*grid.cols+x+k]!,0)/4
  expect(heightAt(dem,lon,lat)).toBeCloseTo(mean,6)
 })
 it('flies to the geographic target and retargets without jumping',()=>{
  const eye=new Vector3(0,40,30),look=new Vector3(),a=new Vector3(...anchor(dem,jade.longitude,jade.latitude)),b=new Vector3(...anchor(dem,north.longitude,north.latitude))
  const first=flightFrom(eye,look,a,5,0);fly(first,480,eye,look);const mid=eye.clone()
  const second=flightFrom(eye,look,b,5,480);expect(fly(second,480,eye,look)).toBe(false);expect(eye.equals(mid)).toBe(true)
  expect(fly(second,1630,eye,look)).toBe(true);expect(look.equals(b)).toBe(true);expect(eye.y).toBeGreaterThan(b.y)
 })
 it('shares the sect record and leaves unoccupied peaks without a leader or members',()=>{
  expect(owner(jade)).toBe(owner(east));expect(owner(jade)).toMatchObject({memberCount:1284,sectMasterName:'玄霄真人',headquartersTerritoryId:jade.territoryId})
  expect(owner(north)).toBeUndefined();expect(north.territoryStatus).toBe('未佔領')
  expect(sects.every(s=>s.ownedTerritoryIds.includes(s.headquartersTerritoryId))).toBe(true)
 })
 it('creates an encounter without mutating ownership or changing the 32-piece game',()=>{
  const params=encounter(jade);expect(params.territoryId).toBe(jade.territoryId);expect(params.defendingSectId).toBe(owner(jade)?.sectId)
  expect(params.attackingSectId).not.toBe(params.defendingSectId);expect(encounter(north).defendingSectId).toBeNull()
  expect(freshMatch('CULTIVATION').pieces).toHaveLength(32);expect(jade.spiritEnergyProduction).toBeNull()
 })
})
