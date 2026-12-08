import {useEffect, useRef, type MouseEvent, type PointerEvent, type RefObject} from 'react'

const clickTolerancePx = 8
const foldThresholdPx = 36
const fullPreviewDistancePx = 52
const previewProperty = '--fold-preview'

export function BidFoldCorner({paper}: {paper: RefObject<HTMLDivElement | null>}) {
  const cancelDrag = useRef<(() => void) | null>(null)
  const dragged = useRef(false)

  useEffect(() => () => cancelDrag.current?.(), [])

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary || cancelDrag.current) return
    const {clientX: startX, clientY: startY, pointerId} = event
    const form = event.currentTarget.form
    const paperElement = paper.current
    const listeners = new AbortController()
    const pointerOptions = {signal: listeners.signal, capture: true}
    let foldDistance = 0
    dragged.current = false

    function clearDrag() {
      listeners.abort()
      cancelDrag.current = null
      paperElement?.style.removeProperty(previewProperty)
    }
    cancelDrag.current = clearDrag

    // The pointer can leave the corner while the player is folding the paper.
    window.addEventListener('pointermove', move => {
      if (move.pointerId !== pointerId) return
      const left = startX - move.clientX
      const up = startY - move.clientY
      if (Math.hypot(left, up) > clickTolerancePx) dragged.current = true
      foldDistance = Math.max(0, Math.min(left, up))
      const progress = Math.min(foldDistance / fullPreviewDistancePx, 1)
      paperElement?.style.setProperty(previewProperty, String(progress))
    }, pointerOptions)
    window.addEventListener('pointerup', release => {
      if (release.pointerId !== pointerId) return
      clearDrag()
      if (foldDistance >= foldThresholdPx) form?.requestSubmit()
    }, pointerOptions)
    window.addEventListener('pointercancel', cancel => {
      if (cancel.pointerId === pointerId) clearDrag()
    }, pointerOptions)
    window.addEventListener('blur', clearDrag, {signal: listeners.signal})
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    // A drag can still produce a pointer click when it ends over the button.
    if (dragged.current && event.detail > 0) event.preventDefault()
  }

  return (
    <button type="submit" className="bid-fold-corner" onPointerDown={startDrag} onClick={handleClick}>
      <span className="bid-fold-corner-icon" aria-hidden="true"/>
      <span>摺起符紙<small aria-hidden="true">向左上拖曳或點按</small></span>
    </button>
  )
}
