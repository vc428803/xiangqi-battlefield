import {useLayoutEffect, useRef, type RefObject} from 'react'
import {inkProgress, paintDigit, reviseInk, type InkDigit} from './handwrittenNumbers'

const digitWidth = 24
const digitHeight = 34

function attachInk(canvas: HTMLCanvasElement, input: HTMLInputElement, brush: HTMLSpanElement) {
  if (typeof ResizeObserver === 'undefined') return
  const drawingContext = canvas.getContext('2d')
  const surface = canvas.parentElement
  if (!drawingContext || !surface) return
  const context = drawingContext
  const inkContainer = surface
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const layout = {width: 0, height: 0, pixelRatio: 1, advance: 0, glyphHeight: 0, paddingLeft: 0}
  let frameId = 0
  let hasRenderedValue = false
  let digits: InkDigit[] = []

  function scheduleDraw() {
    if (!frameId) frameId = requestAnimationFrame(draw)
  }

  function draw(now: number) {
    frameId = 0
    const {width, height, pixelRatio, advance, glyphHeight, paddingLeft} = layout
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    context.clearRect(0, 0, width, height)
    context.strokeStyle = '#412820'
    context.lineCap = 'round'

    const inkLeft = paddingLeft - input.scrollLeft
    const inkTop = (height - glyphHeight) * .5
    const scaleX = advance / digitWidth
    const scaleY = glyphHeight / digitHeight
    let animating = false
    let brushTip: {x: number; y: number} | undefined
    for (const [index, entry] of digits.entries()) {
      const progress = inkProgress(entry, now)
      animating ||= progress < 1
      const digitLeft = inkLeft + index * advance
      context.save()
      context.translate(digitLeft, inkTop)
      context.scale(scaleX, scaleY)
      const nib = paintDigit(context, entry.digit, progress)
      context.restore()
      if (nib) brushTip = {x: digitLeft + nib.x * scaleX, y: inkTop + nib.y * scaleY}
    }

    if (brushTip && brushTip.x >= 0 && brushTip.x <= width) {
      brush.hidden = false
      brush.style.transform = `translate(${brushTip.x}px,${brushTip.y}px)`
    } else {
      brush.hidden = true
    }
    const inkState = animating ? 'writing' : 'idle'
    if (inkContainer.dataset.inkState !== inkState) inkContainer.dataset.inkState = inkState
    if (animating) scheduleDraw()
  }

  function measureInput() {
    layout.width = input.clientWidth
    layout.height = input.clientHeight
    if (!layout.width || !layout.height) return

    const style = getComputedStyle(input)
    const fontSize = parseFloat(style.fontSize)
    layout.pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(layout.width * layout.pixelRatio)
    canvas.height = Math.round(layout.height * layout.pixelRatio)
    context.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
    layout.advance = context.measureText('0').width
    layout.glyphHeight = Math.min(layout.height - 10, fontSize * .96)
    layout.paddingLeft = parseFloat(style.paddingLeft)
    scheduleDraw()
  }

  function write(value: string) {
    const drawAsInk = /^[0-9]+$/.test(value)
    const animate = hasRenderedValue && !reducedMotion.matches
    digits = drawAsInk ? reviseInk(digits, value, performance.now(), animate) : []
    hasRenderedValue = true
    inkContainer.dataset.inkVisible = String(drawAsInk)
    scheduleDraw()
  }

  function onMotionPreferenceChange() {
    if (reducedMotion.matches) digits = digits.map(entry => ({...entry, starts: -Infinity}))
    scheduleDraw()
  }

  measureInput()
  const observer = new ResizeObserver(measureInput)
  observer.observe(input)
  window.addEventListener('resize', measureInput)
  input.addEventListener('scroll', scheduleDraw)
  reducedMotion.addEventListener('change', onMotionPreferenceChange)

  function dispose() {
    cancelAnimationFrame(frameId)
    observer.disconnect()
    window.removeEventListener('resize', measureInput)
    input.removeEventListener('scroll', scheduleDraw)
    reducedMotion.removeEventListener('change', onMotionPreferenceChange)
    delete inkContainer.dataset.inkVisible
    delete inkContainer.dataset.inkState
  }

  return {write, dispose}
}

export function BidAmountInk({field, value}: {field: RefObject<HTMLInputElement | null>; value: string}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const brush = useRef<HTMLSpanElement>(null)
  const painter = useRef<ReturnType<typeof attachInk>>(undefined)

  useLayoutEffect(() => {
    if (!field.current || !canvas.current || !brush.current) return
    const attached = attachInk(canvas.current, field.current, brush.current)
    painter.current = attached
    return () => {
      attached?.dispose()
      painter.current = undefined
    }
  }, [field])

  useLayoutEffect(() => {
    painter.current?.write(value)
  }, [value])

  return (
    <>
      <canvas ref={canvas} className="bid-ink-canvas" aria-hidden="true"/>
      <span ref={brush} className="bid-ink-brush" aria-hidden="true" hidden/>
    </>
  )
}
