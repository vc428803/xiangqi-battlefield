import {expect,it} from 'vitest'
import {startChess,resolveTurn} from './turn'
import {legacyChessVersion} from './xiangqi'
it('archives previous rulesets and starts new rooms under capture rules',()=>{
 const old=startChess(0,180000,legacyChessVersion)
 expect(()=>resolveTurn(old,'red',null,180000)).toThrow('歷史對局')
 expect(startChess(0).match.ruleset_version).toBe('xiangqi-capture-v1')
})
