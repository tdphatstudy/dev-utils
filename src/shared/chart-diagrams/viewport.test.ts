import { describe, expect, it } from 'vitest'
import { pinchCanvasView, wheelCanvasView, zoomCanvasView } from './viewport'

const size = { width: 800, height: 600 }
const point = { x: 320, y: 280 }
const input = { deltaX: 0, deltaY: -.15, deltaMode: 0, ctrlKey: true, metaKey: false, shiftKey: false }

describe('canvas viewport gestures', () => {
  it('accumulates small and batched trackpad pinch events without a dead zone', () => {
    let view = { x: 0, y: 0, zoom: 1 }
    for (let index = 0; index < 80; index++) view = wheelCanvasView(view, input, point, size)
    expect(view.zoom).toBeCloseTo(Math.exp(.024), 10)
    expect((point.x - view.x) / view.zoom).toBeCloseTo(point.x, 10)
    expect((point.y - view.y) / view.zoom).toBeCloseTo(point.y, 10)
  })
  it('pans horizontally and vertically independently of document size or scrollbars', () => {
    const view = wheelCanvasView({ x: 0, y: 0, zoom: .5 }, { ...input, ctrlKey: false, deltaX: -60, deltaY: 40 }, point, size)
    expect(view).toEqual({ x: 60, y: -40, zoom: .5 })
    expect(wheelCanvasView(view, { ...input, ctrlKey: false, shiftKey: true, deltaY: 20 }, point, size)).toEqual({ x: 40, y: -40, zoom: .5 })
  })
  it('handles line and page wheel units and clamps zoom without moving the anchor', () => {
    expect(wheelCanvasView({ x: 0, y: 0, zoom: 1 }, { ...input, ctrlKey: false, deltaMode: 1, deltaY: 2 }, point, size).y).toBe(-32)
    expect(wheelCanvasView({ x: 0, y: 0, zoom: 1 }, { ...input, ctrlKey: false, deltaMode: 2, deltaY: 1 }, point, size).y).toBe(-600)
    const view = zoomCanvasView({ x: 100, y: -20, zoom: 2 }, 100, point)
    expect(view.zoom).toBe(4)
    expect((point.x - view.x) / view.zoom).toBe((point.x - 100) / 2)
  })
  it('combines a two-finger pinch and centroid translation around the original world point', () => {
    const before = [{ x: 100, y: 100 }, { x: 200, y: 100 }] as const
    const after = [{ x: 80, y: 130 }, { x: 280, y: 130 }] as const
    const view = pinchCanvasView({ x: 0, y: 0, zoom: 1 }, before, after)
    expect(view).toEqual({ x: -120, y: -70, zoom: 2 })
    expect((180 - view.x) / view.zoom).toBe(150)
    expect((130 - view.y) / view.zoom).toBe(100)
  })
  it('preserves view for invalid wheel deltas and avoids a jump at very small Fit scale', () => {
    const view = { x: 10, y: 20, zoom: .1 }
    expect(wheelCanvasView(view, { ...input, deltaY: 10 }, point, size)).toEqual(view)
    expect(wheelCanvasView(view, { ...input, ctrlKey: false, deltaX: Infinity, deltaY: NaN }, point, size)).toEqual(view)
  })
})
