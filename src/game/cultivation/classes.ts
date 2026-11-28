import {labels,type PieceType,type Faction} from '../pieces'
import {skills} from '../commands/skills'

export type RulesMode='CLASSIC_WAR'|'CULTIVATION'
export const classes={
  GENERAL:['SECT_MASTER','掌門','聚靈號令','凝聚靈氣，提升附近同門攻擊。'],
  ADVISOR:['FORMATION_MASTER','陣法師','玄靈護盾','守護相鄰同門，亦可集四名修士布陣。'],
  ELEPHANT:['BODY_CULTIVATOR','體修','金身震地','運勁震地，打擊四鄰敵修。'],
  CHARIOT:['SWORD_CULTIVATOR','劍修','破罡劍訣','直線御劍，削弱敵方護體防禦。'],
  HORSE:['ESCAPE_CULTIVATOR','遁修','流光遁術','遁行換位，再從落點襲擊敵修。'],
  CANNON:['SPELL_CULTIVATOR','法修','玄雷天降','藉一道媒介引雷，波及目標四鄰。'],
  SOLDIER:['WANDERING_CULTIVATOR','散修','凝氣護體','凝氣固守，提升本回合防禦。'],
} as const satisfies Record<PieceType,readonly [string,string,string,string]>
export const unitName=(mode:RulesMode,type:PieceType,f:Faction)=>mode==='CULTIVATION'?classes[type][1]:labels[type][f]
export const artName=(mode:RulesMode,type:PieceType)=>mode==='CULTIVATION'?classes[type][2]:skills[type].name
