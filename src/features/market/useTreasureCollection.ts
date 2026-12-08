import {useEffect,useState} from 'react'
import {readTreasureCollection,type TreasureCollectionPage} from './useMarket'

type Result = {key:string} & ({page:TreasureCollectionPage;error?:never}|{error:string;page?:never})

export function useTreasureCollection(player:string,query='',selected?:string){
 const [revision,setRevision]=useState(0)
 const [result,setResult]=useState<Result>()
 const key=JSON.stringify([player,query,selected,revision])

 useEffect(()=>{
  const controller=new AbortController()
  const {signal}=controller
  void readTreasureCollection(player,signal,query,selected).then(page=>{
   if(!signal.aborted)setResult({key,page})
  },cause=>{
   if(!signal.aborted)setResult({key,error:cause instanceof Error?cause.message:'無法讀取我的寶物。'})
  })
  return ()=>controller.abort()
 },[key,player,query,selected])

 const current=result?.key===key?result:undefined
 return {page:current?.page,error:current?.error,loading:!current,refresh:()=>setRevision(value=>value+1)}
}
