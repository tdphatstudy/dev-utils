import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { diagramDocumentBounds, diagramEdgePoints, diagramEdgeLabelLayout, diagramNodeLabelLines, diagramTextColor, type DiagramDocument, type DiagramNode, type DiagramShape } from '@shared/chart-diagrams/document'
import { moveDiagramSelection } from '@shared/chart-diagrams/editing'
import { useI18n } from '@renderer/i18n'

export type CanvasMode = 'select' | 'connect' | 'pan'
type Gesture = { pointer: number; type: 'move' | 'resize' | 'connect' | 'marquee'; id: string; ids: string[]; x: number; y: number; before: DiagramDocument; previousSelection: string[] }
type Props = {
  document: DiagramDocument
  selected: string[]
  mode: CanvasMode
  zoom: number
  snap: boolean
  onZoom: (zoom: number) => void
  connecting: string | null
  select: (ids: string[]) => void
  connect: (id: string) => void
  commit: (next: DiagramDocument, before?: DiagramDocument) => void
  preview: (next: DiagramDocument) => void
  add: (shape: DiagramShape, x: number, y: number) => void
  onGestureChange: (active: boolean) => void
}

export function NodeShape({ node }: { node: DiagramNode }): JSX.Element {
  const { width: w, height: h, fill, stroke } = node
  const style = { fill, stroke, strokeWidth: 2 }
  switch (node.shape) {
    case 'ellipse': return <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...style} />
    case 'diamond': return <polygon points={`${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}`} {...style} />
    case 'database': { const cap = Math.min(16, h / 6); return <g {...style}><path d={`M0 ${cap} A${w / 2} ${cap} 0 0 1 ${w} ${cap} V${h - cap} A${w / 2} ${cap} 0 0 1 0 ${h - cap} Z`} /><path d={`M0 ${cap} A${w / 2} ${cap} 0 0 0 ${w} ${cap}`} fill="none" /></g> }
    case 'note': { const fold = Math.min(20, w / 4, h / 4); return <g {...style}><path d={`M0 0 H${w - fold} L${w} ${fold} V${h} H0 Z`} /><path d={`M${w - fold} 0 V${fold} H${w}`} fill="none" /></g> }
    default: return <rect width={w} height={h} rx={node.shape === 'rounded' ? 14 : 0} {...style} />
  }
}

export function DiagramCanvas({ document, selected, mode, zoom, snap, onZoom, connecting, select, connect, commit, preview, add, onGestureChange }: Props): JSX.Element {
  const { t } = useI18n()
  const svgRef = useRef<SVGSVGElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const live = useRef(document)
  live.current = document
  const pan = useRef<{ pointer: number; x: number; y: number; left: number; top: number } | null>(null)
  const [line, setLine] = useState<{ from: string; x: number; y: number } | null>(null)
  const [editing, setEditing] = useState<{ id: string; label: string; before: DiagramDocument } | null>(null)
  const [space, setSpace] = useState(false)
  const [marquee, setMarquee] = useState<{ x: number; y: number; width: number; height: number } | null>(null)
  const oldZoom = useRef(zoom)
  const anchor = useRef<{ x: number; y: number; screenX: number; screenY: number } | null>(null)
  const wheelState = useRef({ zoom, onZoom, editing: !!editing })
  wheelState.current = { zoom, onZoom, editing: !!editing }
  useEffect(() => {
    const release = (): void => setSpace(false)
    const blur = (): void => {
      release()
      const active = pan.current
      if (!active) return
      pan.current = null
      onGestureChange(false)
      if (viewport.current?.hasPointerCapture(active.pointer)) viewport.current.releasePointerCapture(active.pointer)
    }
    const keyup = (event: KeyboardEvent): void => { if (event.code === 'Space') release() }
    window.addEventListener('keyup', keyup)
    window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keyup', keyup); window.removeEventListener('blur', blur) }
  }, [])
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const wheel = (event: WheelEvent): void => {
      if (!(event.ctrlKey || event.metaKey)) return
      event.preventDefault()
      const state = wheelState.current
      if (gesture.current || pan.current || state.editing || !event.deltaY) return
      const box = element.getBoundingClientRect()
      const screenX = event.clientX - box.left, screenY = event.clientY - box.top
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1)
      const factor = Math.exp(-Math.max(-200, Math.min(200, delta)) * .002)
      const next = Math.round(Math.max(.25, Math.min(4, state.zoom * factor)) * 100) / 100
      if (next === state.zoom) return
      anchor.current = { x: (element.scrollLeft + screenX) / state.zoom, y: (element.scrollTop + screenY) / state.zoom, screenX, screenY }
      state.onZoom(next)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [])
  useLayoutEffect(() => {
    const element = viewport.current
    if (element && oldZoom.current !== zoom) {
      const previous = oldZoom.current
      const at = anchor.current ?? { x: (element.scrollLeft + element.clientWidth / 2) / previous, y: (element.scrollTop + element.clientHeight / 2) / previous, screenX: element.clientWidth / 2, screenY: element.clientHeight / 2 }
      element.scrollLeft = at.x * zoom - at.screenX
      element.scrollTop = at.y * zoom - at.screenY
    }
    oldZoom.current = zoom
    anchor.current = null
  }, [zoom])
  const bounds = diagramDocumentBounds(document)
  const point = (x: number, y: number): { x: number; y: number } => {
    const matrix = svgRef.current?.getScreenCTM()
    if (!matrix) return { x: 0, y: 0 }
    const value = new DOMPoint(x, y).matrixTransform(matrix.inverse())
    return { x: value.x, y: value.y }
  }
  const start = (event: PointerEvent, id: string, type: Gesture['type']): void => {
    if (event.button !== 0 || gesture.current || editing) return
    event.preventDefault(); event.stopPropagation()
    if (mode === 'connect' && type === 'move') { connect(id); return }
    if (event.shiftKey && type === 'move') { select(selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id]); return }
    const ids = type === 'move' && selected.includes(id) ? selected : [id]
    select(ids)
    const at = point(event.clientX, event.clientY)
    gesture.current = { pointer: event.pointerId, type, id, ids, ...at, before: document, previousSelection: selected }
    onGestureChange(true)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (type === 'connect') setLine({ from: id, ...at })
  }
  const move = (event: PointerEvent): void => {
    const active = gesture.current
    if (!active || active.pointer !== event.pointerId) return
    const at = point(event.clientX, event.clientY)
    if (active.type === 'marquee') {
      const box = { x: Math.min(active.x, at.x), y: Math.min(active.y, at.y), width: Math.abs(at.x - active.x), height: Math.abs(at.y - active.y) }
      setMarquee(box)
      select([...new Set([...active.ids, ...active.before.nodes.filter(node => node.x >= box.x && node.y >= box.y && node.x + node.width <= box.x + box.width && node.y + node.height <= box.y + box.height).map(node => node.id)])])
      return
    }
    if (active.type === 'connect') { setLine({ from: active.id, ...at }); return }
    const original = active.before.nodes.find(node => node.id === active.id)
    if (!original) return
    let dx = at.x - active.x, dy = at.y - active.y
    if (snap && !event.altKey) {
      if (active.type === 'move') { dx = Math.round((original.x + dx) / 10) * 10 - original.x; dy = Math.round((original.y + dy) / 10) * 10 - original.y }
      else { dx = Math.round((original.width + dx) / 10) * 10 - original.width; dy = Math.round((original.height + dy) / 10) * 10 - original.height }
    }
    const changed = active.type === 'move'
      ? { ...original, x: Math.round(Math.max(0, Math.min(5000, original.x + dx))), y: Math.round(Math.max(0, Math.min(5000, original.y + dy))) }
      : { ...original, width: Math.round(Math.max(40, Math.min(1200, original.width + dx))), height: Math.round(Math.max(40, Math.min(1200, original.height + dy))) }
    const next = active.type === 'move' ? moveDiagramSelection(active.before, active.ids, Math.round(dx), Math.round(dy)) : { ...active.before, nodes: active.before.nodes.map(node => node.id === original.id ? changed : node) }
    live.current = next
    preview(next)
  }
  const end = (event: PointerEvent, cancelled = false): void => {
    const active = gesture.current
    if (!active || active.pointer !== event.pointerId) return
    gesture.current = null
    onGestureChange(false)
    setLine(null)
    setMarquee(null)
    if (cancelled) { preview(active.before); select(active.previousSelection) }
    else if (active.type === 'marquee') { /* Selection does not change the document or its undo history. */ }
    else if (active.type === 'connect') {
      const at = point(event.clientX, event.clientY)
      const target = [...document.nodes].reverse().find(node => node.id !== active.id && at.x >= node.x && at.x <= node.x + node.width && at.y >= node.y && at.y <= node.y + node.height)
      if (target && !document.edges.some(edge => edge.from === active.id && edge.to === target.id)) commit({ ...document, edges: [...document.edges, { id: `edge-${crypto.randomUUID()}`, from: active.id, to: target.id, label: '' }] })
    } else commit(live.current, active.before)
    if (svgRef.current?.hasPointerCapture(event.pointerId)) svgRef.current.releasePointerCapture(event.pointerId)
  }
  const finishText = (cancelled = false): void => {
    if (editing) {
      if (cancelled) preview(editing.before)
      else commit({ ...document, nodes: document.nodes.map(node => node.id === editing.id ? { ...node, label: editing.label } : node) }, editing.before)
    }
    setEditing(null)
  }
  const editedNode = editing && document.nodes.find(node => node.id === editing.id)
  return <div ref={viewport} className={`diagram-canvas-viewport mode-${space ? 'pan' : mode}`} data-diagram-viewport dir="ltr"
    style={{ backgroundSize: `${10 * zoom}px ${10 * zoom}px` }}
    onScroll={event => { event.currentTarget.style.backgroundPosition = `${-event.currentTarget.scrollLeft}px ${-event.currentTarget.scrollTop}px` }}
    onKeyDownCapture={event => {
      if (event.code !== 'Space' || event.ctrlKey || event.metaKey || event.altKey || event.target instanceof Element && event.target.closest('input,textarea,[contenteditable="true"]')) return
      event.preventDefault(); event.stopPropagation(); setSpace(true)
    }}
    onPointerDownCapture={event => {
      if (!viewport.current || gesture.current || editing || !((mode === 'pan' || space) && event.button === 0 || event.button === 1)) return
      event.preventDefault(); event.stopPropagation()
      pan.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.current.scrollLeft, top: viewport.current.scrollTop }
      svgRef.current?.focus({ preventScroll: true })
      onGestureChange(true)
      viewport.current.setPointerCapture(event.pointerId)
    }}
    onPointerMove={event => {
      const active = pan.current
      if (!active || active.pointer !== event.pointerId || !viewport.current) return
      viewport.current.scrollLeft = active.left - event.clientX + active.x
      viewport.current.scrollTop = active.top - event.clientY + active.y
    }}
    onPointerUp={event => { if (pan.current?.pointer === event.pointerId) { pan.current = null; onGestureChange(false) } }}
    onPointerCancel={() => { if (pan.current) { pan.current = null; onGestureChange(false) } }} onLostPointerCapture={() => { if (pan.current) { pan.current = null; onGestureChange(false) } }}
    onDragOver={event => { if (event.dataTransfer.types.includes('application/devfusion-shape')) event.preventDefault() }}
    onDrop={event => {
      const shape = event.dataTransfer.getData('application/devfusion-shape')
      if (!['rectangle', 'rounded', 'ellipse', 'diamond', 'database', 'note'].includes(shape)) return
      event.preventDefault()
      const at = point(event.clientX, event.clientY)
      add(shape as DiagramShape, at.x - 80, at.y - 45)
    }}>
    <div className="diagram-canvas-sheet" style={{ width: bounds.width * zoom, height: bounds.height * zoom }}>
      <svg ref={svgRef} data-diagram-canvas role="group" aria-label={t('Diagram canvas')} viewBox={`0 0 ${bounds.width} ${bounds.height}`} width="100%" height="100%" tabIndex={0}
        onPointerMove={move} onPointerUp={event => end(event)} onPointerCancel={event => end(event, true)} onLostPointerCapture={event => end(event, true)}
        onPointerDown={event => {
          if (event.target !== event.currentTarget || event.button !== 0 || editing) return
          svgRef.current?.focus({ preventScroll: true })
          if (mode !== 'select') { select([]); return }
          event.preventDefault()
          const at = point(event.clientX, event.clientY)
          gesture.current = { pointer: event.pointerId, type: 'marquee', id: '', ids: event.shiftKey ? selected : [], ...at, before: document, previousSelection: selected }
          if (!event.shiftKey) select([])
          onGestureChange(true)
          event.currentTarget.setPointerCapture(event.pointerId)
        }}>
        <defs><marker id="canvas-connection-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="currentColor" /></marker></defs>
        {document.edges.map(edge => {
          const from = document.nodes.find(node => node.id === edge.from), to = document.nodes.find(node => node.id === edge.to)
          if (!from || !to) return null
          const { x1, y1, x2, y2 } = diagramEdgePoints(from, to)
          const label = diagramEdgeLabelLayout(edge, { x1, y1, x2, y2 })
          return <g key={edge.id} data-diagram-edge={edge.id} role="button" tabIndex={0} aria-label={edge.label || `${from.label} → ${to.label}`} aria-pressed={selected.includes(edge.id)} className={`diagram-connection ${selected.includes(edge.id) ? 'is-selected' : ''}`}
            onPointerDown={event => { if (event.button !== 0) return; event.stopPropagation(); select(event.shiftKey ? selected.includes(edge.id) ? selected.filter(id => id !== edge.id) : [...selected, edge.id] : [edge.id]); event.currentTarget.focus({ preventScroll: true }) }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); select(event.shiftKey ? [...new Set([...selected, edge.id])] : [edge.id]) } }}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth="16" />
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={selected.includes(edge.id) ? 3 : 2} markerEnd="url(#canvas-connection-arrow)" />
            {edge.label && <g><rect x={label.x - label.width / 2} y={label.y - label.height / 2} width={label.width} height={label.height} rx="4" fill="var(--mac-bg)" /><text x={label.x} y={label.y + 5 - (label.lines.length - 1) * 9} textAnchor="middle" className="diagram-edge-label">{label.lines.map((text, index) => <tspan key={index} x={label.x} dy={index ? 18 : 0}>{text}</tspan>)}</text></g>}
          </g>
        })}
        {document.nodes.map(node => {
          const lines = diagramNodeLabelLines(node)
          return <g key={node.id} data-diagram-node={node.id} transform={`translate(${node.x} ${node.y})`} role="button" tabIndex={0} aria-label={node.label || t('Shape')} aria-pressed={selected.includes(node.id)} className="diagram-node"
            onPointerDown={event => { event.currentTarget.focus({ preventScroll: true }); start(event, node.id, 'move') }} onDoubleClick={() => { select([node.id]); setEditing({ id: node.id, label: node.label, before: document }) }}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (mode === 'connect') connect(node.id); else select(event.shiftKey ? [...new Set([...selected, node.id])] : [node.id]) } }}>
            <NodeShape node={node} />
            <text x={node.width / 2} y={node.height / 2 - (lines.length - 1) * 9} fill={diagramTextColor(node.fill)} textAnchor="middle" dominantBaseline="middle" pointerEvents="none">{lines.map((text, index) => <tspan key={index} x={node.width / 2} dy={index ? 18 : 0}>{text}</tspan>)}</text>
            {(selected.includes(node.id) || connecting === node.id) && <>
              <rect x={-5} y={-5} width={node.width + 10} height={node.height + 10} rx="4" className="diagram-selection" pointerEvents="none" />
              {selected.length <= 1 && <><rect data-diagram-resize={node.id} role="button" aria-label={t('Resize shape')} x={node.width - 5} y={node.height - 5} width="12" height="12" className="diagram-resize" onPointerDown={event => start(event, node.id, 'resize')} />
              <circle data-diagram-port={node.id} cx={node.width + 9} cy={node.height / 2} r="7" className="diagram-port" onPointerDown={event => start(event, node.id, 'connect')} /></>}
            </>}
          </g>
        })}
        {line && (() => { const from = document.nodes.find(node => node.id === line.from); return from && <line x1={from.x + from.width / 2} y1={from.y + from.height / 2} x2={line.x} y2={line.y} className="diagram-pending-connection" pointerEvents="none" /> })()}
        {marquee && <rect {...marquee} className="diagram-marquee" pointerEvents="none" />}
      </svg>
      {editedNode && editing && <textarea key={editedNode.id} data-diagram-inline-label autoFocus aria-label={t('Label')} value={editing.label} maxLength={2000}
        style={{ left: editedNode.x * zoom, top: editedNode.y * zoom, width: editedNode.width * zoom, height: editedNode.height * zoom }}
        onChange={event => { const label = event.target.value; setEditing({ ...editing, label }); preview({ ...document, nodes: document.nodes.map(node => node.id === editing.id ? { ...node, label } : node) }) }} onBlur={() => finishText()}
        onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); finishText(true) } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); finishText() } }} />}
    </div>
  </div>
}
