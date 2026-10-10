export type CanvasPoint = { x: number; y: number }
export type CanvasView = CanvasPoint & { zoom: number }
const finite = (value: number): number => Number.isFinite(value) ? value : 0
const offset = (value: number): number => Math.max(-1e7, Math.min(1e7, finite(value)))
export const canvasZoom = (value: number): number => Math.max(.1, Math.min(4, Number.isFinite(value) ? value : 1))

export function panCanvasView(view: CanvasView, dx: number, dy: number): CanvasView {
  return { ...view, x: offset(view.x + finite(dx)), y: offset(view.y + finite(dy)) }
}

/** Keep the same world point under the pointer. Rounding is for display only. */
export function zoomCanvasView(view: CanvasView, requested: number, at: CanvasPoint): CanvasView {
  const zoom = canvasZoom(requested), ratio = zoom / view.zoom
  return { x: offset(at.x - (at.x - view.x) * ratio), y: offset(at.y - (at.y - view.y) * ratio), zoom }
}

export function wheelCanvasView(view: CanvasView, input: { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }, at: CanvasPoint, size: { width: number; height: number }): CanvasView {
  const dx = finite(input.deltaX) * (input.deltaMode === 1 ? 16 : input.deltaMode === 2 ? size.width : 1)
  const dy = finite(input.deltaY) * (input.deltaMode === 1 ? 16 : input.deltaMode === 2 ? size.height : 1)
  if (input.ctrlKey || input.metaKey) return zoomCanvasView(view, view.zoom * Math.exp(-Math.max(-200, Math.min(200, dy)) * .002), at)
  return input.shiftKey && dx === 0 ? panCanvasView(view, -dy, 0) : panCanvasView(view, -dx, -dy)
}

export function pinchCanvasView(view: CanvasView, before: readonly [CanvasPoint, CanvasPoint], after: readonly [CanvasPoint, CanvasPoint]): CanvasView {
  const midpoint = (points: readonly [CanvasPoint, CanvasPoint]): CanvasPoint => ({ x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 })
  const distance = (points: readonly [CanvasPoint, CanvasPoint]): number => Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
  const start = midpoint(before), end = midpoint(after)
  const next = zoomCanvasView(view, view.zoom * Math.max(1, distance(after)) / Math.max(1, distance(before)), start)
  return panCanvasView(next, end.x - start.x, end.y - start.y)
}
