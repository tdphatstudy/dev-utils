import { MAX_DIAGRAM_NODES, MAX_DIAGRAM_EDGES, type DiagramDocument, type DiagramNode } from './document'

export type DiagramAlignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'horizontal' | 'vertical'

/** Clamp the whole selection together, preserving the distances between shapes. */
export function moveDiagramSelection(document: DiagramDocument, selection: readonly string[], dx: number, dy: number): DiagramDocument {
  const nodes = document.nodes.filter(node => selection.includes(node.id))
  if (!nodes.length) return document
  dx = Math.max(-Math.min(...nodes.map(node => node.x)), Math.min(5000 - Math.max(...nodes.map(node => node.x)), dx))
  dy = Math.max(-Math.min(...nodes.map(node => node.y)), Math.min(5000 - Math.max(...nodes.map(node => node.y)), dy))
  return { ...document, nodes: document.nodes.map(node => selection.includes(node.id) ? { ...node, x: node.x + dx, y: node.y + dy } : node) }
}

export function removeDiagramSelection(document: DiagramDocument, selection: readonly string[]): DiagramDocument {
  return { ...document, nodes: document.nodes.filter(node => !selection.includes(node.id)), edges: document.edges.filter(edge => !selection.includes(edge.id) && !selection.includes(edge.from) && !selection.includes(edge.to)) }
}

/** Only copy connections whose two endpoints are included in the copied group. */
export function duplicateDiagramSelection(document: DiagramDocument, selection: readonly string[], id: () => string): { document: DiagramDocument; selection: string[] } | null {
  const nodes = document.nodes.filter(node => selection.includes(node.id))
  const edges = document.edges.filter(edge => nodes.some(node => node.id === edge.from) && nodes.some(node => node.id === edge.to))
  if (!nodes.length || document.nodes.length + nodes.length > MAX_DIAGRAM_NODES || document.edges.length + edges.length > MAX_DIAGRAM_EDGES) return null
  const shifted = moveDiagramSelection(document, selection, 30, 30)
  const ids = new Map(nodes.map(node => [node.id, `node-${id()}`]))
  const copies = shifted.nodes.filter(node => ids.has(node.id)).map(node => ({ ...node, id: ids.get(node.id)! }))
  const connections = edges.map(edge => ({ ...edge, id: `edge-${id()}`, from: ids.get(edge.from)!, to: ids.get(edge.to)! }))
  return { document: { ...document, nodes: [...document.nodes, ...copies], edges: [...document.edges, ...connections] }, selection: copies.map(node => node.id) }
}

export function alignDiagramSelection(document: DiagramDocument, selection: readonly string[], alignment: DiagramAlignment): DiagramDocument {
  const nodes = document.nodes.filter(node => selection.includes(node.id))
  if (nodes.length < (alignment === 'horizontal' || alignment === 'vertical' ? 3 : 2)) return document
  const horizontal = ['left', 'center', 'right', 'horizontal'].includes(alignment)
  const axis = horizontal ? 'x' : 'y', size = horizontal ? 'width' : 'height'
  const start = Math.min(...nodes.map(node => node[axis])), end = Math.max(...nodes.map(node => node[axis] + node[size]))
  let changed: DiagramNode[]
  if (alignment === 'horizontal' || alignment === 'vertical') {
    const sorted = [...nodes].sort((a, b) => a[axis] - b[axis])
    const last = sorted[sorted.length - 1]
    const gap = (last[axis] + last[size] - start - nodes.reduce((total, node) => total + node[size], 0)) / (nodes.length - 1)
    let at = start
    changed = sorted.map(node => { const next = { ...node, [axis]: at }; at += node[size] + gap; return next })
  } else changed = nodes.map(node => ({ ...node, [axis]: alignment === 'left' || alignment === 'top' ? start : alignment === 'right' || alignment === 'bottom' ? end - node[size] : (start + end - node[size]) / 2 }))
  const min = Math.min(...changed.map(node => node[axis])), max = Math.max(...changed.map(node => node[axis]))
  if (max - min > 5000) return document
  const shift = min < 0 ? -min : max > 5000 ? 5000 - max : 0
  return { ...document, nodes: document.nodes.map(node => { const next = changed.find(value => value.id === node.id); return next ? { ...next, [axis]: next[axis] + shift } : node }) }
}
