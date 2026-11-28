import {createContext,useContext} from 'react'

type Disposable={dispose():void}
export function visualPool(){
  const entries=new Map<string,Disposable>()
  return {get<T extends Disposable>(key:string,create:()=>T):T{
    const existing=entries.get(key)
    if(existing)return existing as T
    const resource=create()
    entries.set(key,resource)
    return resource
  },dispose(){entries.forEach(item=>item.dispose());entries.clear()}}
}
export const VisualPool=createContext<ReturnType<typeof visualPool>|null>(null)
export function useVisualPool(){return useContext(VisualPool)!}
