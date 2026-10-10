import { describe, expect, it } from 'vitest'
import { emptyDiagramDocument, validateDiagramDocument, type DiagramDocument } from './document'
import { alignDiagramSelection, duplicateDiagramSelection, moveDiagramSelection, removeDiagramSelection } from './editing'

const document: DiagramDocument = { ...emptyDiagramDocument(), nodes: [
  { id: 'a', shape: 'rectangle', x: 10, y: 20, width: 100, height: 60, label: 'A', fill: '#fff', stroke: '#000' },
  { id: 'b', shape: 'ellipse', x: 200, y: 170, width: 80, height: 90, label: 'B', fill: '#fff', stroke: '#000' },
  { id: 'c', shape: 'diamond', x: 500, y: 400, width: 120, height: 100, label: 'C', fill: '#fff', stroke: '#000' }
], edges: [{ id: 'ab', from: 'a', to: 'b', label: 'inside' }, { id: 'bc', from: 'b', to: 'c', label: 'outside' }] }

describe('diagram selection editing', () => {
  it('clamps a move as a group and leaves unselected shapes and connections unchanged', () => {
    const next = moveDiagramSelection(document, ['a', 'b'], -100, 6000)
    expect(next.nodes.map(node => [node.x, node.y])).toEqual([[0, 4850], [190, 5000], [500, 400]])
    expect(next.edges).toBe(document.edges)
    expect(document.nodes[0].x).toBe(10)
    validateDiagramDocument(next)
  })
  it('duplicates a group with new IDs and only its internal connections', () => {
    let value = 0
    const result = duplicateDiagramSelection(document, ['a', 'b'], () => String(++value))!
    expect(result.selection).toEqual(['node-1', 'node-2'])
    expect(result.document.nodes.slice(3).map(node => [node.x, node.y])).toEqual([[40, 50], [230, 200]])
    expect(result.document.edges.at(-1)).toEqual({ id: 'edge-3', from: 'node-1', to: 'node-2', label: 'inside' })
    expect(result.document.edges).toHaveLength(3)
    validateDiagramDocument(result.document)
  })
  it('rejects a duplicate exceeding document capacity without partial changes', () => {
    const full = { ...document, nodes: Array.from({ length: 150 }, (_, index) => ({ ...document.nodes[0], id: String(index) })) }
    expect(duplicateDiagramSelection(full, ['0'], () => 'copy')).toBeNull()
    expect(full.nodes).toHaveLength(150)
  })
  it('deletes all selected shapes and incident or explicitly selected edges', () => {
    const next = removeDiagramSelection(document, ['a', 'bc'])
    expect(next.nodes.map(node => node.id)).toEqual(['b', 'c'])
    expect(next.edges).toEqual([])
    validateDiagramDocument(next)
  })
  it('aligns mixed sizes by their extents or centers', () => {
    for (const alignment of ['left', 'center', 'right', 'top', 'middle', 'bottom'] as const) {
      const next = alignDiagramSelection(document, ['a', 'b', 'c'], alignment)
      const horizontal = ['left', 'center', 'right'].includes(alignment)
      const values = next.nodes.map(node => node[horizontal ? 'x' : 'y'] + (alignment === 'center' || alignment === 'middle' ? node[horizontal ? 'width' : 'height'] / 2 : alignment === 'right' || alignment === 'bottom' ? node[horizontal ? 'width' : 'height'] : 0))
      expect(new Set(values).size).toBe(1)
      validateDiagramDocument(next)
    }
  })
  it('distributes equal gaps while preserving outer bounds', () => {
    const next = alignDiagramSelection(document, ['a', 'b', 'c'], 'horizontal')
    expect(next.nodes[0].x).toBe(10)
    expect(next.nodes[2].x).toBe(500)
    expect(next.nodes[1].x - next.nodes[0].x - next.nodes[0].width).toBe(next.nodes[2].x - next.nodes[1].x - next.nodes[1].width)
    validateDiagramDocument(next)
  })
  it('keeps right alignment valid near the document coordinate limit', () => {
    const near = { ...document, nodes: document.nodes.map((node, index) => ({ ...node, x: 5000, width: index === 0 ? 1200 : 40 })) }
    const next = alignDiagramSelection(near, ['a', 'b', 'c'], 'right')
    expect(new Set(next.nodes.map(node => node.x + node.width)).size).toBe(1)
    validateDiagramDocument(next)
  })
  it('keeps the first and last anchors when an interior shape extends beyond the last one', () => {
    const wide = { ...document, nodes: document.nodes.map((node, index) => ({ ...node, x: index === 0 ? 0 : index === 1 ? 4990 : 5000, width: index === 1 ? 1200 : 40 })) }
    const next = alignDiagramSelection(wide, ['a', 'b', 'c'], 'horizontal')
    expect(next.nodes.map(node => node.x)).toEqual([0, 1920, 5000])
    validateDiagramDocument(next)
  })
})
