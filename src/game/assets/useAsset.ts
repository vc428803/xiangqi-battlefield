import {useCallback,useContext,useEffect,useMemo,useSyncExternalStore} from 'react'
import {ArtContext,assetUrl,type AssetKind} from './catalog'
import {assetCache} from './cache'

// Keep the displayed asset subscribed while the requested LOD is decoding.
// Disabling art or failing a request immediately returns to the procedural mesh.
function displaySlot(){
  let current:string|null=null,release:(()=>void)|undefined
  return {
    read(request:string|null){
      const state=assetCache.read(request)
      if(request && state.status==='loading' && current)return assetCache.read(current)
      return state
    },
    hold(url:string|null){
      if(url===current)return
      const previous=release
      current=url;release=url?assetCache.subscribe(url,()=>{}):undefined
      previous?.()
    },
  }
}
export function useAsset(kind:AssetKind){
  return useAssetUrl(assetUrl(kind,useContext(ArtContext)))
}
export function useAssetUrl(url:string|null){
  const slot=useMemo(()=>displaySlot(),[])
  const subscribe=useCallback((fn:()=>void)=>assetCache.subscribe(url,fn),[url])
  const requested=useSyncExternalStore(subscribe,()=>assetCache.read(url))
  useEffect(()=>{
    if(!url || requested.status==='failed')slot.hold(null)
    else if(requested.status==='ready')slot.hold(url)
  },[requested,slot,url])
  useEffect(()=>()=>slot.hold(null),[slot])
  const displayed=slot.read(url)
  return displayed.status==='ready'?displayed.scene:null
}
