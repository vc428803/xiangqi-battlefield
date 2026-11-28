import {createClient} from '@supabase/supabase-js'
import {accountStore,type Gateway} from '../../features/auth/account'
import type {Profile} from '../../features/profile/profile'
import type {Membership} from '../../features/sect/membership'

function connect():Gateway|null{
 const url=import.meta.env.VITE_SUPABASE_URL as string|undefined
 const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string|undefined
 if(!url||!key?.startsWith('sb_publishable_'))return null
 let host:URL
 try{host=new URL(url)}catch{return null}
 if(!(/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)||/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(url)))return null
 const db=createClient(host.origin,key,{auth:{flowType:'pkce',detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}})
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
    history.replaceState(null,'','/')
    if(denied||!code)throw Error('OAuth callback')
    const {data,error}=await db.auth.exchangeCodeForSession(code)
    if(error)throw error
    return data.user?.id??null
   }
   const {data,error}=await db.auth.getSession();if(error)throw error
   return data.session?.user.id??null
  },
  async load(id){
   const [p,m]=await Promise.all([
    db.from('profiles').select('display_name,avatar_url').eq('id',id).maybeSingle<Profile>(),
    db.from('sect_members').select('role,sects(name)').eq('user_id',id).eq('membership_status','ACTIVE').maybeSingle<{role:Membership['role'];sects:{name:string}}>()
   ])
   if(p.error||m.error)throw Error('Identity unavailable')
   return {profile:p.data,membership:m.data?{name:m.data.sects.name,role:m.data.role}:null}
  },
  async save(id,profile){
   const {error}=await db.from('profiles').insert({id,...profile})
   if(error&&error.code!=='23505')throw error
  },
  async login(){
   const {error}=await db.auth.signInWithOAuth({
    provider:'google',
    options:{redirectTo:location.origin+'/auth/callback',queryParams:{prompt:'select_account'}},
   })
   if(error)throw error
  },
  async logout(){const {error}=await db.auth.signOut({scope:'local'});if(error)throw error}
 }
}
export const account=accountStore(connect())
