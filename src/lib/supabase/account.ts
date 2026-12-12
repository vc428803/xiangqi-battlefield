import {createClient} from '@supabase/supabase-js'
import {accountStore,type Gateway} from '../../features/auth/account'
import type {Profile} from '../../features/profile/profile'
import type {Membership} from '../../features/sect/membership'
import {publicDirectory} from './sectDirectory'
import {worldWrite,type WorldSession} from '../../features/incarnation/worldSession'
import {rememberPeakReturn,takePeakReturn} from '../../features/world/peakRoute'
import {guestRelease} from '../../release'

function createBackend(){
 if(guestRelease||import.meta.env.VITE_WORLD_ROSTER_PREVIEW==='enabled')return null
 const url=import.meta.env.VITE_SUPABASE_URL as string|undefined
 const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string|undefined
 if(!url||!key?.startsWith('sb_publishable_'))return null
 let host:URL
 try{host=new URL(url)}catch{return null}
 if(!(/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)||/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(url)))return null
 return createClient(host.origin,key,{auth:{flowType:'pkce',detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}})
}
const db=createBackend()
export interface PeakDrawTotals {
 validEntries:number;notSelected:number;lastSelectedAt:string|null
 consecutiveNotSelected:number;priorityAfter:number
}
export interface PeakStatus {enabled:boolean;serverTime:string;nextDraw:string;awaitingWorker?:boolean;turn?:{seat:'red'|'black';active:'red'|'black';deadline:string};used:number;personal:number;personalLimit:number;participants:number;matchId:string|null;status:'waiting'|'lost'|'selected'|'finished'|'idle';drawTotals?:PeakDrawTotals}
async function peakRequest(op:'enter'|'status'|'cancel',mountain:string,signal?:AbortSignal,playerId?:string){
 const token=await arenaAccessToken(playerId)
 signal?.throwIfAborted()
 if(playerId&&!token)throw Error('Peak identity unavailable')
 const response=await fetch('/peak-api/'+op+'/'+encodeURIComponent(mountain),{method:op==='status'?'GET':'POST',headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store',signal})
 if(!response.ok)throw Error('Peak request not confirmed')
 return response.json() as Promise<unknown>
}
export async function enterPeak(mountainId:string,playerId?:string){await peakRequest('enter',mountainId,undefined,playerId)}
export async function cancelPeak(mountainId:string,playerId?:string){await peakRequest('cancel',mountainId,undefined,playerId)}
export async function readPeak(mountainId:string,signal?:AbortSignal,playerId?:string):Promise<PeakStatus>{
 const value=await peakRequest('status',mountainId,signal,playerId)
 if(!value||typeof value!=='object')throw Error('Invalid peak response')
 const row=value as Partial<PeakStatus>
 if(typeof row.enabled!=='boolean'||typeof row.status!=='string'||!['idle','selected','waiting','finished','lost'].includes(row.status)||
    ![row.used,row.personal,row.personalLimit,row.participants].every(Number.isSafeInteger)||
    ![row.serverTime,row.nextDraw].every(v=>typeof v==='string'&&Number.isFinite(Date.parse(v)))||
    !(row.matchId===null||typeof row.matchId==='string'))throw Error('Invalid peak response')
 if(row.turn&&(!['red','black'].includes(row.turn.seat)||!['red','black'].includes(row.turn.active)||
    typeof row.turn.deadline!=='string'||!Number.isFinite(Date.parse(row.turn.deadline))))throw Error('Invalid peak turn')
 if(row.drawTotals!==undefined){
  const totals=row.drawTotals
  if(!totals||![totals.validEntries,totals.notSelected,totals.consecutiveNotSelected,totals.priorityAfter]
      .every(v=>Number.isSafeInteger(v)&&v>=0)||
     totals.notSelected>totals.validEntries||totals.consecutiveNotSelected>totals.notSelected||totals.priorityAfter<1||
     (totals.lastSelectedAt!==null&&!(typeof totals.lastSelectedAt==='string'&&Number.isFinite(Date.parse(totals.lastSelectedAt)))))
   throw Error('Invalid peak draw totals')
 }
 return row as PeakStatus
}
export async function arenaAccessToken(expectedPlayer?:string){
 const session=await db?.auth.getSession()
 if(expectedPlayer&&session?.data.session?.user.id!==expectedPlayer)return undefined
 return session?.data.session?.access_token
}
export interface PublicSect {id:string;name:string;emblem:string;faction_color:string;mountain_id:string;mountain_name:string;elevation_meters:number;member_count:number}
const directory=publicDirectory(async()=>{
 if(!db)throw Error("offline")
 const {data,error}=await db.from("sect_directory").select("id,name,emblem,faction_color,mountain_id,mountain_name,elevation_meters,member_count").order("id").returns<PublicSect[]>()
 if(error||data?.length!==5)throw Error("directory unavailable")
 return data
})
export const readSectDirectory=()=>directory.read()
function connect(client:NonNullable<typeof db>):Gateway{
 const db=client
 const world=import.meta.env.VITE_WORLD_INCARNATION==='enabled'
 async function enterWorld(id:string,operation:'restore'|'rebirth'|`claim/${string}`){
  const token=await arenaAccessToken(id)
  if(!token)throw Error('Identity unavailable')
  const incarnation=await worldWrite<WorldSession>(operation,token)
  if(incarnation.status!=='inhabiting')return {incarnation,profile:null,membership:null}
  const member=await db.from('sect_members').select('role,sects(name)').eq('user_id',id)
   .eq('membership_status','ACTIVE').maybeSingle<{role:Membership['role'];sects:{name:string}}>()
  if(member.error)throw Error('Membership unavailable')
  directory.invalidate()
  return {incarnation,profile:{display_name:incarnation.character.name,avatar_url:'/avatars/'+incarnation.character.appearance+'.svg'},
   membership:member.data?{name:member.data.sects.name,role:member.data.role}:incarnation.membership}
 }
 return {
  subscribe(listener){
   const {data}=db.auth.onAuthStateChange((event,s)=>{
    if(event==='INITIAL_SESSION')return // restore() also handles the PKCE callback.
    // Do not start SDK queries while Auth still holds its event lock.
    setTimeout(()=>listener(s?.user.id??null),0)
   })
   return ()=>data.subscription.unsubscribe()
  },
  async restore(){
   if(location.pathname==='/auth/callback'){
    const params=new URLSearchParams(location.search),code=params.get('code')
    const denied=params.has('error')||new URLSearchParams(location.hash.slice(1)).has('error')
    const peakReturn=takePeakReturn()
    history.replaceState(null,'','/')
    if(denied||!code)throw Error('OAuth callback')
    const {data,error}=await db.auth.exchangeCodeForSession(code)
    if(error)throw error
    if(data.user&&peakReturn){
     history.replaceState(null,'','/'+peakReturn)
     window.dispatchEvent(new Event('hashchange'))
    }
    return data.user?.id??null
   }
   const {data,error}=await db.auth.getSession();if(error)throw error
   return data.session?.user.id??null
  },
  async load(id){
   if(world)return enterWorld(id,'restore')
   const [p,m]=await Promise.all([
    db.from('profiles').select('display_name,avatar_url').eq('id',id).maybeSingle<Profile>(),
    db.from('sect_members').select('role,sects(name)').eq('user_id',id).eq('membership_status','ACTIVE').maybeSingle<{role:Membership['role'];sects:{name:string}}>()
   ])
   if(p.error||m.error)throw Error('Identity unavailable')
   return {profile:p.data,membership:m.data?{name:m.data.sects.name,role:m.data.role}:null}
  },
  rebirth:world?id=>enterWorld(id,'rebirth'):undefined,
  claim:world?(id,offer)=>enterWorld(id,`claim/${encodeURIComponent(offer)}`):undefined,
  markSeen:world?async(id,life)=>{
   const token=await arenaAccessToken(id)
   if(token)await worldWrite('seen/'+life,token)
  }:undefined,
  async save(id,profile){
   if(world)throw Error('Character names come from the world roster')
   const {error}=await db.from('profiles').insert({id,...profile})
   if(error&&error.code!=='23505')throw error
   directory.invalidate()
  },
  async login(){
   rememberPeakReturn(location.hash)
   const {error}=await db.auth.signInWithOAuth({
    provider:'google',
    options:{redirectTo:location.origin+'/auth/callback',queryParams:{prompt:'select_account'}},
   })
   if(error)throw error
  },
  async logout(){const {error}=await db.auth.signOut({scope:'local'});if(error)throw error}
 }
}
export const account=accountStore(db?connect(db):null)
