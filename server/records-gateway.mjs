// 5176 may still be serving an older acceptance SPA. Never send credentials
// to its HTML fallback. The probe uses the same fixed loopback host as Vite.
export function recordsGateway(localRecords,peakProxy,request=fetch,clock=Date.now){
 let checkedUntil=0,supported=false,pending
 async function probe(){
  try{
   const response=await request('http://127.0.0.1:5176/pvp/records?mode=peak',{
    redirect:'error',signal:AbortSignal.timeout(1500)})
   supported=response.status===401&&response.headers.get('content-type')?.includes('application/json')
   await response.body?.cancel()
  }catch{supported=false}
  finally{checkedUntil=clock()+30000;pending=undefined}
 }
 return async(req,res,next)=>{
  if(req.url?.split('?')[0]!=='/pvp/records')return next()
  const mode=new URL(req.url,'http://localhost').searchParams.get('mode')
  if(peakProxy&&mode!=='private'){
   if(clock()>=checkedUntil)await (pending??=probe())
   if(supported)return next()
  }
  return localRecords(req,res,next)
 }
}
