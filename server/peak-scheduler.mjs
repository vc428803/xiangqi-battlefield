// One timer per host. Database time determines when work is actually due.
export function startPeakWorker(rooms,notify){
 let timer,scheduledAt=Infinity,running=false,dirty=false,stopped=false,failures=0
 function schedule(delay){
  if(stopped||performance.now()+delay>=scheduledAt)return
  clearTimeout(timer)
  scheduledAt=performance.now()+delay
  timer=setTimeout(()=>void inspect(),delay)
 }
 async function inspect(){
  scheduledAt=Infinity;running=true
  let delay=1000
  try{
   let due=await rooms.nextWorkDelay()
   if(!stopped&&due!==null&&due<=0){
    notify(await rooms.tick())
    if(!stopped)due=await rooms.nextWorkDelay()
   }
   // Recover work committed by another process; avoid spinning on locked rows.
   delay=Math.max(50,Math.min(due??10000,10000))
   failures=0
  }catch{delay=Math.min(30000,1000*2**Math.min(5,failures++));console.error('Peak worker database check failed')}
  finally{
   running=false;schedule(dirty&&!failures?Math.min(delay,1000):delay);dirty=false
  }
 }
 const unsubscribe=rooms.onEntry(()=>{
  if(running)dirty=true
  else if(!failures)schedule(1000)
 })
 void inspect()
 return ()=>{stopped=true;clearTimeout(timer);unsubscribe()}
}
