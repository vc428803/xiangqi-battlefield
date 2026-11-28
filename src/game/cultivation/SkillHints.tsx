import {createContext} from 'react'
import type {Position} from '../board'
import type {Match} from '../commands/round'

// Private transient input for the two-step charge picker, tied to its planning snapshot.
export type SkillDraft={match:Match;pieceId:string;destination:Position}|null
export const SkillHintContext=createContext<{draft:SkillDraft;setDraft:(draft:SkillDraft)=>void}>({draft:null,setDraft:()=>{}})
