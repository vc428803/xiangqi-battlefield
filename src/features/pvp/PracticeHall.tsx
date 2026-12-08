import {useState} from 'react'
import {classes} from '../../game/cultivation/classes'
import {roles} from '../../game/cultivation/pieceBatch'
import type {Faction,PieceType} from '../../game/pieces'
import {PracticeLesson,type PracticeCue} from './PracticeLesson'
import {PracticeStage,type StageCue} from './PracticeStage'
import './practice-hall.css'

const emblem:Record<PieceType,string>={
 GENERAL:'M3 10 12 4 21 10H3Zm2 3h14M3 21h18M6 14v5m6-5v5m6-5v5',
 ADVISOR:'M12 3a9 9 0 1 0 0 18c-5 0-5-9 0-9s5-9 0-9Zm0 0a9 9 0 0 1 0 18M12 7v.4m0 9.2v.4',
 ELEPHANT:'M4 19 2 14l3-5 4 1V6l3-3 3 3v4l4-1 3 5-2 5-8 2-8-2Zm3-5 5 3 5-3m-5 3v4',
 CHARIOT:'M19 3h2v3l-9 9-3-3 10-9ZM6 11l7 7M8 15l-5 5 1 1 5-5',
 HORSE:'M3 17c3-3 7 3 10-1 2-3-3-4-5-3 2-5 7-7 11-5-2-4-7-6-11-3m-5 8c1-6 7-7 11-7m1 7c4-2 7-1 6 2 0 2-3 3-6 3m-12 2c3-2 6 0 8 0',
 CANNON:'M12 21c-6 0-9-5-6-10 0 3 2 3 3 4-1-5 4-7 4-12 5 4 5 8 4 11l3-2c2 4-2 9-8 9Zm0 0c-4-2-2-6 1-8-1 3 3 5-1 8Z',
 SOLDIER:'M12 21V4m0 10 5-8m-5 13-6-9m6 6 8-3m-8 9-8-6M12 4 9 8m8-2 1-4',
}

function PracticeEmblem({role}:{role:PieceType}){
 return <svg className="practice-emblem" aria-hidden="true" viewBox="0 0 48 52">
  <path className="practice-emblem-shield" d="M24 1 47 14v24L24 51 1 38V14Z"/>
  <path className="practice-emblem-rim" d="M24 5 43 16v20L24 47 5 36V16Z"/>
  <path className="practice-emblem-mark" d={emblem[role]} transform="translate(8 10) scale(1.34)"/>
 </svg>
}

export default function PracticeHall({type,faction,onRole,onFaction,close}:{
 type:PieceType;faction:Faction;onRole:(type:PieceType)=>void;onFaction:(faction:Faction)=>void;close:()=>void
}){
 const [cue,play]=useState<StageCue>({sequence:0,kind:'arrival'})
 const show=(kind:PracticeCue)=>play(previous=>({sequence:previous.sequence+1,kind}))
 return <main className="practice-hall">
  <header className="practice-hall-header">
   <a href="#world">‹ 返回地圖</a><h1>演武殿</h1><button type="button" onClick={close}>返回棋盤 ›</button>
  </header>
  <div className="practice-hall-layout">
   <nav className="practice-roster" aria-label="七職業">
    {roles.map(role=><button type="button" key={role} aria-current={type===role||undefined} onClick={()=>{
     if(type!==role){onRole(role);show('arrival')}
    }}><PracticeEmblem role={role}/>{classes[role][1]}</button>)}
   </nav>
   <PracticeStage type={type} faction={faction} cue={cue} onFaction={side=>{
    if(faction!==side){onFaction(side);show('arrival')}
   }}/>
   <PracticeLesson key={type+faction} type={type} faction={faction} onCue={show}/>
  </div>
 </main>
}
