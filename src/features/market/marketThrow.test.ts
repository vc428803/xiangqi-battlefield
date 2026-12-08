import {expect,it} from 'vitest'
import {Quaternion,Vector3} from 'three'
import {armPose,blueBasket,paperFlight,paperLimit,paperSlot,pendingPapers,traderPosition} from './marketThrow'

it('starts in the moving hand, flies above the rim and lands on the assigned stack slot',()=>{
 const elbow=new Vector3(),hand=new Vector3(),paper=new Vector3(),spin=new Quaternion()
 armPose(.31,elbow,hand)
 expect(paperFlight(8,.31,hand,paper,spin)).toBe('held')
 expect(paper.distanceTo(hand.clone().add(new Vector3(...traderPosition)))).toBeLessThan(.08)
 expect(paperFlight(8,.63,hand,paper,spin)).toBe('airborne')
 expect(paper.y).toBeGreaterThan(.45)
 expect(paper.x).toBeGreaterThan(traderPosition[0])
 expect(paperFlight(8,1.22,hand,paper,spin)).toBe('landed')
 const landing=new Vector3()
 paperSlot(8,landing,new Quaternion())
 expect(paper.distanceTo(landing)).toBeLessThan(.0001)
})

it('keeps all pile positions inside the basket with distinct positions for the first ten bids',()=>{
 const pos=new Vector3(),spin=new Quaternion(),locations=new Set<string>()
 for(let seq=1;seq<=paperLimit;seq++){
  paperSlot(seq,pos,spin)
  expect(Math.abs(pos.x-blueBasket[0])).toBeLessThan(.55)
  expect(Math.abs(pos.z-blueBasket[2])).toBeLessThan(.35)
  if(seq<=10)locations.add(pos.toArray().join())
 }
 expect(locations.size).toBe(10)
})

it('does not replay history or accumulate an unbounded animation backlog',()=>{
 expect(pendingPapers(10,10)).toEqual({start:10,next:null})
 expect(pendingPapers(10,13)).toEqual({start:10,next:11})
 expect(pendingPapers(11,120)).toEqual({start:96,next:97})
})
