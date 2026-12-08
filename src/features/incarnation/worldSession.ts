import type {Membership} from '../sect/membership'

export interface WorldCharacter {
 number:number;id:string;name:string;gender:string;appearance:'jade'|'peak';background:string
 birthplace:string;realm:string|null;location:string;createdAt:string;status:'inhabited'|'vacant'|'reserved'
}
export interface WorldLife {
 generation:number;startedAt:string;endedAt:string|null;endReason:'inactive'|null
 stats:{wins:number;losses:number;draws:number;peakMatches:number;
  recent:{mode:'private'|'peak';mountain:string|null;ended:string;outcome:'W'|'L'|'D';reason:string}[]}|null
}
export interface WorldLease {
 expiresAt:string;lastActiveAt:string;serverTime?:string
 condition:'normal'|'unstable'|'ending'|'completing'
}
export type WorldCandidacy=
 | {status:'waiting';position:number}
 | {status:'offered';offerId:string;claimBy:string;serverTime:string}
 | {status:'offer-expired'}
export type WorldSession=WorldCandidacy
 | {status:'returning';previous:WorldLife&{character:WorldCharacter}}
 | ({status:'inhabiting';character:WorldCharacter;life:WorldLife;reveal:boolean;incarnationId:string;
    membership:Membership|null}&WorldLease)
export interface WorldPopulation {total:number;inhabited:number;vacant:number;reserved:number;ending:number;incarnations:number;waiting:number}
export interface RosterPage {characters:WorldCharacter[];next:number|null}
export interface CharacterHistory {character:WorldCharacter;count:number;lives:WorldLife[]}

export function characterNumber(number:number){
 return String(number).padStart(5,'0')
}
const displayDate=new Intl.DateTimeFormat('zh-TW',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Taipei'})
export const lifeDate=(date:string)=>displayDate.format(Date.parse(date))
export const leaseText={normal:'正常寄宿',unstable:'寄宿不穩定',ending:'即將解除寄宿',completing:'寄宿已到期'}

export async function worldRead<T>(path:string,signal:AbortSignal,token?:string):Promise<T>{
 const response=await fetch('/world-api/'+path,{cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),
  headers:token?{Authorization:'Bearer '+token}:undefined})
 if(!response.ok)throw Error('輪迴名冊暫時無法讀取。')
 return response.json() as Promise<T>
}

export async function worldWrite<T>(path:string,token:string):Promise<T>{
 const response=await fetch('/world-api/'+path,{method:'POST',headers:{Authorization:'Bearer '+token},cache:'no-store',
  signal:AbortSignal.timeout(8000)})
 if(!response.ok)throw Error('輪迴身分暫時無法確認。')
 return response.json() as Promise<T>
}
