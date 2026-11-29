import {useState} from 'react'
import {enterPeak} from '../../lib/supabase/account'

export function PeakRegistration({mountainId,ready}:{mountainId:string;ready:boolean}){
 const [status,setStatus]=useState<'idle'|'sending'|'entered'|'error'>('idle')
 if(import.meta.env.VITE_PEAK_REGISTRATION!=='enabled')return <p>個人資源戰 · 報名尚未開放</p>
 async function enter(){
  setStatus('sending')
  try{await enterPeak(mountainId);setStatus('entered')}catch{setStatus('error')}
 }
 return <div><button disabled={!ready||status==='sending'||status==='entered'} onClick={()=>void enter()}>
  {status==='entered'?'已報名此山峰':status==='sending'?'報名中…':'報名此峰個人資源戰'}</button>
 <small role="status">{!ready?'請先登入並完成建角':status==='error'?'報名未確認，請核對開放時間或稍後再試':status==='entered'?'等候後端抽選':'每山每日最多 10 場'}</small></div>
}
