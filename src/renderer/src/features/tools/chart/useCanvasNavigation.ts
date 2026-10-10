import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { panCanvasView, pinchCanvasView, wheelCanvasView, zoomCanvasView, type CanvasPoint, type CanvasView } from '@shared/chart-diagrams/viewport'

/** A camera can pan at Fit scale; DOM scroll extents are not a navigation boundary. */
export function useCanvasNavigation(viewport: RefObject<HTMLDivElement>, options: {
  zoom: number; fit: boolean; reset: number; width: number; height: number
  onZoom: (zoom: number) => void; blocked: () => boolean
}): {
  view: CanvasView
  current: () => CanvasView
  freeze: () => void
  pan: (view: CanvasView, dx: number, dy: number) => void
  pinch: (view: CanvasView, before: readonly [CanvasPoint, CanvasPoint], after: readonly [CanvasPoint, CanvasPoint]) => void
} {
  const [view, setView] = useState<CanvasView>({ x: 0, y: 0, zoom: options.zoom })
  const current = useRef(view)
  const latest = useRef(options)
  latest.current = options
  const apply = (next: CanvasView): void => {
    current.current = next
    setView(next)
  }
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const resize = (): void => setSize({ width: element.clientWidth, height: element.clientHeight })
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (options.fit) apply({ x: (size.width - options.width * options.zoom) / 2, y: (size.height - options.height * options.zoom) / 2, zoom: options.zoom })
    else if (Math.abs(options.zoom - current.current.zoom) > 1e-10) apply(zoomCanvasView(current.current, options.zoom, { x: size.width / 2, y: size.height / 2 }))
  }, [options.zoom, options.fit, options.reset, options.width, options.height, size.width, size.height])
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const wheel = (event: WheelEvent): void => {
      if (event.target instanceof Element && event.target.closest('textarea,input,[contenteditable="true"]')) return
      event.preventDefault()
      if (latest.current.blocked()) return
      const box = element.getBoundingClientRect()
      const next = wheelCanvasView(current.current, event, { x: event.clientX - box.left, y: event.clientY - box.top }, { width: element.clientWidth, height: element.clientHeight })
      apply(next)
      latest.current.onZoom(next.zoom)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])
  return {
    view, current: () => current.current, freeze: () => latest.current.onZoom(current.current.zoom),
    pan: (before, dx, dy) => apply(panCanvasView(before, dx, dy)),
    pinch: (before, start, end) => { const next = pinchCanvasView(before, start, end); apply(next); latest.current.onZoom(next.zoom) }
  }
}
