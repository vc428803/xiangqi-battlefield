import {useCallback,useContext,useSyncExternalStore} from 'react'
import {ArtContext,assetUrl,type AssetKind} from './catalog'
import {assetCache} from './cache'

export function useAsset(kind:AssetKind){
  const url=assetUrl(kind,useContext(ArtContext))
  const subscribe=useCallback((fn:()=>void)=>assetCache.subscribe(url,fn),[url])
  const state=useSyncExternalStore(subscribe,()=>assetCache.read(url))
  return state.status==='ready'?state.scene:null
}
