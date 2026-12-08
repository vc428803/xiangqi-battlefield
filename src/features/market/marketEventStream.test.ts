import {expect, it, vi} from 'vitest'
import {readMarketEvents} from './marketEventStream'

const encoder = new TextEncoder()

function streamOf(...chunks: string[]) {
 return new ReadableStream<Uint8Array>({
  start(controller) {
   for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
   controller.close()
  },
 })
}

it('dispatches every complete market event in order when they share a read', async () => {
 const notify = vi.fn()
 await readMarketEvents(streamOf('data: ready\n\ndata: changed\n\ndata: wallet\n\n'),
  new AbortController().signal, notify)
 expect(notify.mock.calls).toEqual([['ready'], ['changed'], ['wallet']])
})

it('joins split fields and CRLF separators while ignoring comments and unfinished events', async () => {
 const notify = vi.fn()
 await readMarketEvents(streamOf(': ping\r\n\r\nda', 'ta: rea', 'dy\r', '\n\r', '\n',
  'data: unknown\n\ndata: changed\ndata: wallet\n\n', 'data:changed\n\ndata: wallet\n'),
  new AbortController().signal, notify)
 expect(notify.mock.calls).toEqual([['ready'], ['changed']])
})

it('cancels the underlying stream and skips the rest of the batch on abort', async () => {
 const controller = new AbortController()
 const cancel = vi.fn()
 const body = new ReadableStream<Uint8Array>({
  start(stream) { stream.enqueue(encoder.encode('data: ready\n\ndata: changed\n\n')) },
  cancel,
 })
 const notify = vi.fn(() => controller.abort())
 await readMarketEvents(body, controller.signal, notify)
 expect(notify.mock.calls).toEqual([['ready']])
 expect(cancel).toHaveBeenCalledTimes(1)
 expect(body.locked).toBe(false)
})
