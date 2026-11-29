import {createStore} from 'zustand/vanilla'
import {avatars,validName,type Profile} from '../profile/profile'
import type {Membership} from '../sect/membership'

export interface Gateway {
 subscribe(listener:(id:string|null)=>void):()=>void
 restore():Promise<string|null>
 load(id:string):Promise<{profile:Profile|null;membership:Membership|null}>
 save(id:string,profile:Profile):Promise<void>
 login():Promise<void>
 logout():Promise<void>
}
type Phase='guest'|'loading'|'new'|'ready'|'error'
interface State {phase:Phase;id:string|null;profile:Profile|null;membership:Membership|null;message:string;busy:boolean}
const guest:State={phase:'guest',id:null,profile:null,membership:null,message:'',busy:false}
export function accountStore(api:Gateway|null){
 const initial:State={...guest,phase:api?'loading':'guest'}
 const store=createStore<State>(()=>({...initial}))
 let generation=0
 async function identify(id:string|null,force=false){
  const state=store.getState()
  if(!force&&state.id===id&&['loading','new','ready'].includes(state.phase)&&id)return
  const ticket=++generation
  store.setState({...guest,id,phase:id?'loading':'guest'})
  if(!api||!id)return
  try{
   const details=await api.load(id)
   if(ticket===generation)store.setState({...details,phase:details.profile?'ready':'new'})
  }catch{if(ticket===generation)store.setState({phase:'error',message:'讀取修士資料失敗，請重試。'})}
 }
 return {store,connected:!!api,
  start(){
   if(!api){
    if(location.pathname==='/auth/callback'){
     history.replaceState(null,'','/')
     store.setState({message:'此環境尚未連接帳號服務，無法完成登入。'})
    }
    return ()=>{}
   }
   let active=true,events=0
   const unsub=api.subscribe(id=>{events++;if(active)void identify(id)})
   void api.restore().then(id=>{if(active&&!events)void identify(id)}).catch(()=>{
    if(active&&!events)store.setState({...guest,message:'登入回傳或工作階段恢復失敗，請重新登入。'})
   })
   return ()=>{active=false;generation++;unsub();store.setState({...initial})}
  },
  retry:()=>identify(store.getState().id,true),
  async login(){
   if(!api||store.getState().busy)return
   store.setState({busy:true,message:''})
   try{await api.login()}catch{store.setState({message:'無法開啟 Google 登入，請稍後再試。'})}
   finally{store.setState({busy:false})}
  },
  async logout(){
   if(!api||store.getState().busy)return
   store.setState({busy:true,message:''})
   try{await api.logout();await identify(null)}catch{store.setState({message:'登出失敗，請再試一次。'})}
   finally{store.setState({busy:false})}
  },
  async create(name:string,avatar:string|null){
   const {id,phase,busy}=store.getState()
   if(!api||!id||phase!=='new'||busy)return
   if(!validName(name)||(avatar!==null&&!avatars.some(a=>a===avatar))){store.setState({message:'名稱限 2–16 個中文字、英文字母或數字。'});return}
   store.setState({busy:true,message:''})
   try{await api.save(id,{display_name:name,avatar_url:avatar});if(store.getState().id===id)await identify(id,true)}
   catch{if(store.getState().id===id)store.setState({busy:false,message:'建立資料失敗，請重試。'})}
  }
 }
}
