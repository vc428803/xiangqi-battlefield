import {expect,it} from 'vitest'
import {playScene,startScene} from './replay'
for(const [scene,count] of [['opening',4],['skills',6],['formation',1]] as const){
  it('renders accepted engine results for '+scene,()=>{
    const start=startScene(scene)
    expect(new Set(start.pieces.map(p=>p.position.column+','+p.position.row)).size).toBe(32)
    const result=playScene(start,scene)
    expect(result.resolutionResults).toHaveLength(count)
    expect(result.resolutionResults.every(r=>!r.error)).toBe(true)
    if(scene==='skills')expect(result.pieces.find(p=>p.id==='black-SOLDIER-0')?.alive).toBe(false)
    if(scene==='opening')expect(result.resolutionResults.filter(r=>r.moved)).toHaveLength(2)
    if(scene==='formation')expect(result.formations[0]?.status).toBe('ACTIVE')
  })
}
