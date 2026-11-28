import type {Faction} from '../pieces'

export function wandererDye(material:string,faction:Faction){
  if(material==='PilgrimClasp')return faction==='red'?'#e4bb7f':'#b6cbd2'
  if(material==='Hemp' || material==='HempBrocade')return faction==='red'?'#a76650':'#566770'
  return null
}
