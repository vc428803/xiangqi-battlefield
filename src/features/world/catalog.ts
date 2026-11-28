import audit from './audit.json'
export const checks:Record<string,{surface:number;coordinateDeltaM:number|null;comparisonElevation:number|null}>=audit
import data from './mountains.json'
export const sects=[
  {sectId:'taixuan',sectName:'太玄劍宗',sectMasterName:'玄霄真人',memberCount:1284,emblem:'劍',factionColor:'#edbf72',summits:['玉山主峰','玉山東峰']},
  {sectId:'frost',sectName:'天霜閣',sectMasterName:'寒江子',memberCount:762,emblem:'霜',factionColor:'#90d5e9',summits:['雪山主峰']},
  {sectId:'cloud',sectName:'紫霄宗',sectMasterName:'紫衡真人',memberCount:518,emblem:'霄',factionColor:'#c2a5df',summits:['合歡山主峰']},
  {sectId:'mist',sectName:'靈霧宗',sectMasterName:'松岑道人',memberCount:306,emblem:'霧',factionColor:'#9fd3ad',summits:['大塔山']},
  {sectId:'thunder',sectName:'玄雷宗',sectMasterName:'聞雷子',memberCount:432,emblem:'雷',factionColor:'#dc9981',summits:['北大武山']},
].map(s=>({...s,sectMasterId:null,description:'本機虛構測試宗門',headquartersTerritoryId:'tw-'+data.find(p=>p.name===s.summits[0])!.id,ownedTerritoryIds:data.filter(p=>s.summits.includes(p.name)).map(p=>'tw-'+p.id)}))
function range(name:string){
  if(/^玉山|^南玉山|^東小南山/.test(name))return '玉山山脈'
  if(/雪山|大[小]?霸|品田|劍山|佳陽|池有|伊澤/.test(name))return '雪山山脈'
  if(/七星山|大屯山/.test(name))return '大屯火山群'
  if(/大塔山/.test(name))return '阿里山山脈'
  if(/新港山/.test(name))return '海岸山脈'
  if(/合歡|北大武|南湖|秀姑巒|奇萊|中央尖|馬博拉斯/.test(name))return '中央山脈'
  return '待查證'
}
export const mountains=data.map((p,i)=>({...p,mountainRange:p.rangeClaim??range(p.name),territoryId:'tw-'+p.id,
  source:'https://www.openstreetmap.org/node/'+p.id.replace('osm-',''),
  verificationStatus:'公開點位',elevationRank:i<100?i+1:null,spiritVeinGrade:null,spiritEnergyProduction:null,
  territoryStatus:sects.some(s=>s.summits.includes(p.name))?'已佔領':'未佔領',occupyingSectId:sects.find(s=>s.summits.includes(p.name))?.sectId??null}))
export type Mountain=typeof mountains[number]
export const owner=(p:Mountain)=>sects.find(s=>s.sectId===p.occupyingSectId)
export const search=(query:string,catalog:readonly Mountain[]=mountains)=>catalog.filter(p=>[p.name,...p.aliases,p.mountainRange].some(n=>n.includes(query.trim())))
export function encounter(p:Mountain){return {territoryId:p.territoryId,mountainId:p.id,mountainName:p.name,elevationMeters:p.elevationMeters,
  attackingSectId:sects.find(s=>s.sectId!==p.occupyingSectId)!.sectId,defendingSectId:p.occupyingSectId}}
