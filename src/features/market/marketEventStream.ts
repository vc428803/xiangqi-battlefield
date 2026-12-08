export type MarketStreamEvent = 'ready' | 'changed' | 'wallet'

export async function readMarketEvents(
 body: ReadableStream<Uint8Array>,
 signal: AbortSignal,
 notify: (event: MarketStreamEvent) => void,
) {
 const reader = body.getReader()
 const decoder = new TextDecoder()
 let cancellation: Promise<void> | undefined
 const cancel = () => cancellation ??= reader.cancel()
 const onAbort = () => { void cancel().catch(() => {}) }
 let remainder = ''
 let data: string[] = []

 signal.addEventListener('abort', onAbort, {once: true})
 try {
  while (!signal.aborted) {
   const {done, value} = await reader.read()
   if (done) break

   // A read can end partway through a field or contain more than one event.
   const lines = (remainder + decoder.decode(value, {stream:true})).split('\n')
   remainder = lines.pop() ?? ''
   for (const line of lines) {
    if (signal.aborted) return
    const field = line.endsWith('\r') ? line.slice(0, -1) : line
    if (field === '') {
     const event = data.join('\n')
     data = []
     if (event === 'ready' || event === 'changed' || event === 'wallet') notify(event)
    } else if (field === 'data' || field.startsWith('data:')) {
     const payload = field.slice(5)
     data.push(payload.startsWith(' ') ? payload.slice(1) : payload)
    }
   }
  }
 } finally {
  signal.removeEventListener('abort', onAbort)
  try { await cancel() } finally { reader.releaseLock() }
 }
}
