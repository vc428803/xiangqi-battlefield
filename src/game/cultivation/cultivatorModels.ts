import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {PieceType,Faction} from '../pieces'
import {artisan,type Artisan} from './cultivatorKit'

function sectMaster(k:Artisan){
  const {c}=k
  k.head(k.robe(.156,.219));k.cloth(c.light,.2,.13,.15,.195,-.02)
  for(const s of [-1,1]){
    k.sleeve([s*.115,.51,0],[s*.19,.375,.061],.104)
    k.segment(c.metal,[s*.06,.722,0],[s*.047,.835,-.025],.017,.008)
    k.oval(c.silk,[s*.048,.755,0],[.033,.071,.034],[0,0,-s*.3])
  }
  k.box(c.metal,[0,.752,0],[.143,.031,.083])
  k.taper(c.metal,[0,.813,-.012],0,.039,.095,5)
  k.segment(c.metal,[.078,.343,.06],[.11,.277,.093],.009)
  k.box('#92cbb2',[.112,.248,.095],[.055,.077,.025],[0,0,.15])
}
function formationMaster(k:Artisan){
  const {c}=k
  k.head(k.robe(.135,.166))
  k.sleeve([-.105,.51,0],[-.155,.434,.13],.083)
  k.sleeve([.103,.51,0],[.189,.576,.04])
  for(const s of [-1,1]){
    k.box(c.paper,[s*.227,.606+s*.065,.018],[.059,.137,.011],[.16,0,s*.30])
    k.box('#178d86',[s*.227,.608+s*.065,.03],[.016,.073,.012],[.16,0,s*.30])
  }
  k.ring('#8ce2ce',[0,.091,0],.284,.008,[Math.PI/2,0,0],8)
  for(let i=0;i<8;i++){const a=i*Math.PI/4;k.box(c.metal,[.255*Math.sin(a),.093,.255*Math.cos(a)],[.047,.009,.013],[0,a,0])}
}
function bodyCultivator(k:Artisan){
  const {c}=k
  for(const s of [-1,1]){
    k.segment(c.lining,[s*.142,.114,.034],[s*.082,.331,0],.062,.087)
    k.oval(c.silk,[s*.142,.124,.055],[.082,.044,.09])
  }
  k.cloth(c.silk,.312,.136,.139,.196)
  k.oval('#b77a57',[0,.466,0],[.199,.196,.12])
  k.segment(c.metal,[-.14,.563,.076],[.083,.36,.099],.026,.032,4)
  for(const s of [-1,1]){
    k.oval(c.skin,[s*.164,.558,0],[.104,.094,.096])
    k.segment(c.skin,[s*.186,.537,0],[s*.243,.397,.052],.086,.073)
    k.segment(c.metal,[s*.24,.401,.056],[s*.189,.407,.166],.083,.073)
    k.oval(c.silk,[s*.182,.416,.183],[.075,.072,.07])
  }
  k.head(.683,false);k.cloth(c.metal,.347,.038,.146,.153)
}
function swordCultivator(k:Artisan){
  const {c}=k
  k.head(k.robe(.126,.148,.105));k.sleeve([-.10,.52,0],[-.152,.342,0],.054)
  k.sleeve([.103,.52,0],[.182,.443,.084],.052)
  k.sword([.164,.373,.13],[.278,.834,.157])
  k.box(c.lining,[-.069,.485,-.089],[.061,.49,.049],[0,0,-.35])
}
function escapeCultivator(k:Artisan){
  const {c}=k
  k.sword([-.31,.165,-.12],[.32,.192,.145],'#a4e4ec',.044)
  for(const s of [-1,1])k.oval(c.lining,[s*.083,.207,s*.037],[.053,.032,.06])
  k.head(k.robe(.126,.145,.177));k.sleeve([-.097,.586,0],[-.235,.53,-.015],.061)
  k.sleeve([.103,.584,0],[.199,.618,.083],.05)
  k.box(c.light,[-.133,.384,-.121],[.057,.246,.023],[-.65,0,-.43])
  k.ring('#93dcd4',[0,.134,0],.207,.012,[1.35,0,.23],15)
}
function spellCultivator(k:Artisan){
  const {c}=k
  k.head(k.robe(.144,.189));k.sleeve([-.112,.489,0],[-.183,.567,.08],.085)
  k.sleeve([.111,.5,0],[.187,.47,.078])
  k.segment('#775055',[.163,.111,.068],[.218,.715,.06],.018,.025)
  for(const s of [-1,1])k.segment(c.metal,[.217,.686,.061],[.218+s*.067,.794,.063],.022,.01)
  k.taper('#53436a',[0,.755,-.026],.011,.137,.20,7,[0,0,.18])
}
function wanderingCultivator(k:Artisan){
  const {c}=k
  k.head(k.robe(.115,.13,.089,c.light),false)
  k.sleeve([-.092,.491,0],[-.128,.36,0],.048,c.light)
  k.sleeve([.091,.493,0],[.149,.398,.082],.05,c.light)
  k.sword([.126,.343,.092],[.231,.607,.135],k.wood)
  k.oval('#b67c42',[-.131,.293,.079],[.059,.07,.053])
  k.oval('#c58c4a',[-.129,.356,.076],[.037,.04,.036])
  k.taper(k.wood,[-.129,.393,.075],.016,.019,.029)
  k.taper('#a67f53',[0,.733,-.011],.027,.163,.071,12)
}
const bodies:Record<PieceType,(k:Artisan)=>void>={GENERAL:sectMaster,ADVISOR:formationMaster,ELEPHANT:bodyCultivator,
  CHARIOT:swordCultivator,HORSE:escapeCultivator,CANNON:spellCultivator,SOLDIER:wanderingCultivator}

const ornaments:Partial<Record<PieceType,(k:Artisan)=>void>>={
  GENERAL(k){k.ring('#f9d584',[0,.606,-.106],.235,.013);for(const s of [-1,1])k.oval(k.c.metal,[s*.234,.606,-.106],[.024,.041,.017])},
  ADVISOR(k){
    const center:[number,number,number]=[-.14,.489,.162]
    k.taper('#24665f',center,.119,.119,.028,8,[Math.PI*.32,0,0])
    k.ring('#f6dea0',[-.14,.506,.181],.103,.009,[-.565,0,0],8)
    for(let i=0;i<8;i++){const a=i*Math.PI/4;k.box('#d1f7e6',[-.14+.074*Math.sin(a),.51+.061*Math.cos(a),.185-.04*Math.cos(a)],[.034,.009,.012],[0,0,-a])}
  },
  CHARIOT(k){for(const s of [-1,1])k.sword([s*.108,.41,-.103],[s*.261,.86,-.149],'#b4e9ff',.031)},
  CANNON(k){k.oval('#b684ff',[.219,.79,.061],[.063,.075,.061]);k.ring('#a9c6ff',[.219,.79,.061],.091,.009,[.55,.22,.45])},
}
export function cultivatorModel(type:PieceType,faction:Faction,batched=false){
  const base=artisan(faction);base.pedestal()
  const body=artisan(faction);bodies[type](body)
  const decoration=ornaments[type],prop=artisan(faction)
  decoration?.(prop)
  const pedestal=base.finish(),figure=body.finish(),ornament=decoration?prop.finish():null
  if(batched){pedestal.dispose();return {base:null,body:figure,ornament}}
  if(type==='HORSE' || type==='GENERAL' || type==='ADVISOR' || type==='CHARIOT' || type==='SOLDIER')return {base:pedestal,body:figure,ornament}
  const merged=mergeGeometries([pedestal,figure])
  pedestal.dispose();figure.dispose()
  return {base:null,body:merged,ornament}
}
