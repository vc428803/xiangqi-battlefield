import {freshMatch,deploy,deployFormation,deployAttack,deploySkill,submit,finish,nextRound,type Match} from '../../src/game/commands/round'

const at=(column:number,row:number)=>({column,row})
const resolve=(m:Match)=>submit(submit(m,'red'),'black')
export type Scene='skills'|'opening'|'formation'
export function startScene(scene:Scene){
  let m=freshMatch('CULTIVATION')
  if(scene==='formation'){
    m=nextRound(finish(resolve(deploy(deploy(m,'red-CANNON-7',at(5,7)),'red-SOLDIER-2',at(2,5)))))
    m=nextRound(finish(resolve(deploy(m,'red-SOLDIER-2',at(3,5)))))
  }
  if(scene==='skills'){
    const setup:Record<string,ReturnType<typeof at>>={'black-SOLDIER-2':at(3,4),'red-HORSE-1':at(1,5),'black-SOLDIER-4':at(4,2),'red-ELEPHANT-2':at(0,4),'red-SOLDIER-8':at(8,2)}
    m={...m,pieces:m.pieces.map(p=>({...p,position:setup[p.id]??p.position,hp:p.id==='black-SOLDIER-0'?5:p.hp}))}
  }
  return m
}
export function playScene(m:Match,scene:Scene){
  if(scene==='formation')return resolve(deployFormation(m,'red-ADVISOR-3',at(3,7)))
  if(scene==='opening'){
    m=deploy(m,'red-CANNON-7',at(5,7))
    m=deploy(m,'red-SOLDIER-2',at(2,5))
    m=deploySkill(m,'red-SOLDIER-4',{skillId:'DEFENSIVE_FORMATION'})
    return submit(deployAttack(submit(m,'red'),'black-CANNON-1','red-HORSE-1'),'black')
  }
  m=deploySkill(m,'red-HORSE-1',{skillId:'CAVALRY_CHARGE',targetId:'black-SOLDIER-4'},at(2,3))
  m=deploySkill(m,'red-ELEPHANT-2',{skillId:'HEAVY_STOMP'})
  m=deploySkill(m,'red-CANNON-7',{skillId:'AREA_BOMBARDMENT',targetId:'black-HORSE-7'})
  m=submit(m,'red')
  m=deploySkill(m,'black-GENERAL-4',{skillId:'COMMAND_AURA'})
  m=deploySkill(m,'black-ADVISOR-3',{skillId:'IRON_GUARD',targetId:'black-GENERAL-4'})
  m=deploySkill(m,'black-CHARIOT-8',{skillId:'ARMOR_BREAK',targetId:'red-SOLDIER-8'})
  return submit(m,'black')
}
