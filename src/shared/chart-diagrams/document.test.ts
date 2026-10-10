import { describe, expect, it } from 'vitest'
import {
  DIAGRAM_SHAPES, MAX_DIAGRAM_DOCUMENT_BYTES, MAX_DIAGRAM_EDGES, MAX_DIAGRAM_NODES,
  diagramDocumentBounds, diagramEdgePoints, diagramExampleDocument, diagramSvg,
  diagramTextColor, emptyDiagramDocument, nodeBounds, parseDiagramDocument,
  serializeDiagramDocument, validateDiagramDocument, wrapDiagramLabel,
  type DiagramDocument, type DiagramNode, type DiagramShape
} from './document'

const node = (shape: DiagramShape = 'rectangle', overrides: Partial<DiagramNode> = {}): DiagramNode => ({
  id: 'node-1', shape, x: 100, y: 100, width: 200, height: 100,
  label: 'Node label', fill: '#dbeafe', stroke: '#2563eb', ...overrides
})
const project = (nodes: DiagramNode[] = [node()]): DiagramDocument => ({ ...emptyDiagramDocument(), nodes })

describe('canvas diagram projects', () => {
  it('creates fresh independent documents and validates the built-in example', () => {
    const first = emptyDiagramDocument()
    first.nodes.push(node())
    expect(emptyDiagramDocument().nodes).toEqual([])
    expect(validateDiagramDocument(diagramExampleDocument())).toEqual(diagramExampleDocument())
  })

  it('round trips Unicode, multiline text, colors, geometry and unfinished source losslessly', () => {
    const document = diagramExampleDocument()
    document.title = 'Thiết kế 日本語 😀'
    document.nodes[0] = node('note', { label: 'Tiếng Việt\r\n日本語 😀\t<hello> & "world"', x: 10.25, fill: '#abc', stroke: '#112233cc' })
    document.edges[0].from = 'node-1'
    document.source = { kind: 'sequence', text: '\uFEFF\r\nsequenceDiag\r\n  Client-' }
    expect(parseDiagramDocument(serializeDiagramDocument(document))).toEqual(document)
    const validated = validateDiagramDocument(document)
    validated.nodes[0].label = 'Changed'
    expect(document.nodes[0].label).toContain('Tiếng Việt')
  })

  it('preserves empty and incomplete advanced source drafts', () => {
    for (const source of ['', 'flow', 'flowchart LR\n A[', 'sequenceDiagram\nparticipant']) {
      const document = { ...project(), source: { kind: 'flowchart' as const, text: source } }
      expect(parseDiagramDocument(serializeDiagramDocument(document))).toEqual(document)
    }
  })

  it.each([
    { format: 'another.diagram' }, { version: 2 }, { title: 'x'.repeat(161) },
    { nodes: null }, { edges: {} }, { unexpected: true },
    { source: { kind: 'unknown', text: '' } }, { source: { kind: 'flowchart', text: '\u0000' } },
    { source: { kind: 'flowchart', text: '界'.repeat(5500) } },
    { source: { kind: 'flowchart', text: 'x'.repeat(16385) } }
  ])('refuses invalid document fields %j', (change) => {
    expect(() => validateDiagramDocument({ ...project(), ...change })).toThrow()
  })

  it.each([
    { shape: 'unsupported' }, { x: -1 }, { y: 5001 }, { x: NaN }, { y: Infinity },
    { width: 39 }, { height: 1201 }, { width: '200' }, { id: '' }, { id: '<node>' },
    { id: 'x'.repeat(81) }, { label: 'x'.repeat(2001) }, { label: '\u0000' }, { label: '\uD800' },
    { label: '\uDC00' }, { label: '\uFFFF' }, { fill: 'red' }, { stroke: 'url(https://example.com)' },
    { fill: '#11223' }, { fill: '#fff" onload="alert(1)' }, { unexpected: 'field' }
  ])('refuses invalid node fields %j', (change) => {
    expect(() => validateDiagramDocument(project([ { ...node(), ...change } as DiagramNode ]))).toThrow()
  })

  it('rejects duplicate IDs across nodes and edges, missing endpoints and self connections', () => {
    expect(() => validateDiagramDocument(project([node(), node()]))).toThrow('duplicate IDs')
    const document = project([node(), node('ellipse', { id: 'node-2', x: 400 })])
    const edge = { id: 'edge-1', from: 'node-1', to: 'node-2', label: '' }
    expect(() => validateDiagramDocument({ ...document, edges: [edge, edge] })).toThrow('duplicate IDs')
    expect(() => validateDiagramDocument({ ...document, edges: [{ ...edge, id: 'node-1' }] })).toThrow('duplicate IDs')
    expect(() => validateDiagramDocument({ ...document, edges: [{ ...edge, to: 'missing' }] })).toThrow('missing shape')
    expect(() => validateDiagramDocument({ ...document, edges: [{ ...edge, to: 'node-1' }] })).toThrow('two different shapes')
    expect(() => validateDiagramDocument({ ...document, edges: [{ ...edge, label: 'x'.repeat(501) }] })).toThrow('Connection label')
  })

  it('accepts exact item limits and refuses work beyond them', () => {
    const nodes = Array.from({ length: MAX_DIAGRAM_NODES }, (_, index) => node('rectangle', { id: `node-${index}` }))
    const edges = Array.from({ length: MAX_DIAGRAM_EDGES }, (_, index) => ({ id: `edge-${index}`, from: 'node-0', to: 'node-1', label: '' }))
    expect(validateDiagramDocument({ ...project(nodes), edges }).edges).toHaveLength(MAX_DIAGRAM_EDGES)
    expect(() => validateDiagramDocument(project([...nodes, node('note', { id: 'extra' })]))).toThrow('150')
    expect(() => validateDiagramDocument({ ...project(nodes), edges: [...edges, { ...edges[0], id: 'extra' }] })).toThrow('200')
  })

  it('bounds UTF-8 input before parsing and rejects corrupt JSON', () => {
    const raw = JSON.stringify(project())
    expect(parseDiagramDocument('\uFEFF' + raw)).toEqual(project())
    expect(() => parseDiagramDocument('{broken')).toThrow('valid JSON')
    expect(() => parseDiagramDocument(' '.repeat(MAX_DIAGRAM_DOCUMENT_BYTES) + raw)).toThrow('1 MiB')
    expect(() => parseDiagramDocument('界'.repeat(MAX_DIAGRAM_DOCUMENT_BYTES / 2))).toThrow('1 MiB')
    expect(() => parseDiagramDocument(null as unknown as string)).toThrow()
    const nodes = Array.from({ length: 150 }, (_, index) => node('rectangle', { id: `n${index}`, label: '界'.repeat(2000) }))
    const edges = Array.from({ length: 200 }, (_, index) => ({ id: `e${index}`, from: 'n0', to: 'n1', label: '界'.repeat(500) }))
    expect(() => validateDiagramDocument({ ...project(nodes), edges })).toThrow('1 MiB')
  })

  it('saves every admitted compact document even near the UTF-8 limit', () => {
    const nodes = Array.from({ length: 150 }, (_, index) => node('rectangle', { id: `n${index}`, label: '界'.repeat(1930) }))
    const edges = Array.from({ length: 200 }, (_, index) => ({ id: `e${index}`, from: 'n0', to: 'n1', label: '界'.repeat(200) }))
    const document = validateDiagramDocument({ ...project(nodes), edges })
    const raw = serializeDiagramDocument(document)
    expect(new TextEncoder().encode(raw).byteLength).toBeLessThanOrEqual(MAX_DIAGRAM_DOCUMENT_BYTES)
    expect(parseDiagramDocument(raw)).toEqual(document)
  })

  it('rejects getters, custom prototypes, sparse arrays and prototype pollution without execution', () => {
    let called = false
    const getter = Object.defineProperty({ ...project() }, 'title', { get() { called = true; return 'hidden' } })
    expect(() => validateDiagramDocument(getter)).toThrow('plain data')
    expect(called).toBe(false)
    expect(() => validateDiagramDocument(Object.create(project()))).toThrow('invalid object')
    const nodes = [node()]
    Object.defineProperty(nodes, '0', { get() { called = true; return node() } })
    expect(() => validateDiagramDocument({ ...project(), nodes })).toThrow('plain data')
    expect(called).toBe(false)
    expect(() => validateDiagramDocument({ ...project(), nodes: new Array(1) })).toThrow('plain data')
    expect(() => parseDiagramDocument(JSON.stringify(project()).replace('"title":', '"__proto__":{"polluted":true},"title":'))).toThrow('unsupported fields')
    expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false)
  })
})

describe('canvas diagram connector geometry', () => {
  it.each(DIAGRAM_SHAPES)('connects %s shapes at their cardinal boundaries', (shape) => {
    const source = node(shape)
    const right = node(shape, { id: 'right', x: 500 })
    const below = node(shape, { id: 'below', y: 400 })
    expect(diagramEdgePoints(source, right)).toEqual({ x1: 300, y1: 150, x2: 500, y2: 150 })
    expect(diagramEdgePoints(source, below)).toEqual({ x1: 200, y1: 200, x2: 200, y2: 400 })
  })

  it('places angled ellipse and diamond endpoints on their mathematical outlines', () => {
    for (const shape of ['ellipse', 'diamond'] as const) {
      const source = node(shape)
      const target = node(shape, { id: 'target', x: 500, y: 350 })
      const p = diagramEdgePoints(source, target)
      for (const [n, x, y] of [[source, p.x1, p.y1], [target, p.x2, p.y2]] as const) {
        const dx = (x - n.x - n.width / 2) / (n.width / 2)
        const dy = (y - n.y - n.height / 2) / (n.height / 2)
        expect(shape === 'ellipse' ? dx * dx + dy * dy : Math.abs(dx) + Math.abs(dy)).toBeCloseTo(1, 10)
      }
    }
  })

  it('accounts for rounded corners, note folds and database caps', () => {
    const square = node('rounded', { width: 100, height: 100 })
    const target = node('rectangle', { x: 400, y: 400, width: 100, height: 100 })
    const rounded = diagramEdgePoints(square, target)
    expect(rounded.x1).toBeLessThan(200)
    expect((rounded.x1 - 186) ** 2 + (rounded.y1 - 186) ** 2).toBeCloseTo(14 ** 2, 8)
    const noteShape = node('note', { width: 100, height: 100 })
    const folded = diagramEdgePoints(noteShape, node('rectangle', { x: 400, y: 0, width: 100, height: 100 }))
    expect(folded.x1 - folded.y1).toBeLessThanOrEqual(80 + 1e-8)
    const database = node('database')
    const cap = diagramEdgePoints(database, node('rectangle', { x: 300, y: 500 }))
    if (cap.y1 > 184) expect(((cap.x1 - 200) / 100) ** 2 + ((cap.y1 - 184) / 16) ** 2).toBeCloseTo(1, 10)
    expect(cap.x1).toBeGreaterThan(200)
    expect(cap.y1).toBeLessThan(200)
  })

  it('returns finite endpoints when two different nodes overlap exactly', () => {
    const points = diagramEdgePoints(node(), node('ellipse', { id: 'other' }))
    expect(Object.values(points).every(Number.isFinite)).toBe(true)
    expect(points).toEqual({ x1: 300, y1: 150, x2: 100, y2: 150 })
  })

  it('bounds every shape and labels without changing saved coordinates', () => {
    const document = project([node('note', { x: 5000, y: 5000, width: 1200, height: 1200 })])
    expect(nodeBounds(document.nodes)).toEqual({ minX: 5000, minY: 5000, maxX: 6200, maxY: 6200 })
    expect(diagramDocumentBounds(document)).toEqual({ width: 6240, height: 6240 })
    expect(diagramDocumentBounds(emptyDiagramDocument())).toEqual({ width: 1000, height: 700 })
  })
})

describe('safe portable diagram SVG', () => {
  it('renders every supported shape, arrow connectors and wrapped labels', () => {
    const nodes = DIAGRAM_SHAPES.map((shape, index) => node(shape, { id: `node-${index}`, x: index * 220, label: 'First line\nSecond line' }))
    const document = { ...project(nodes), edges: [{ id: 'arrow', from: 'node-0', to: 'node-1', label: 'Connection label' }] }
    const result = diagramSvg(document)
    expect(result.svg).toContain('<ellipse')
    expect(result.svg).toContain('<polygon')
    expect(result.svg).toContain('rx="14"')
    expect(result.svg).toContain('marker-end="url(#diagram-arrow)"')
    expect(result.svg).toContain('<tspan')
    expect(result.svg).not.toMatch(/foreignObject|<style|<image|<script|href=/)
    expect(result.width).toBeGreaterThan(nodes.at(-1)!.x + nodes.at(-1)!.width)
  })

  it('escapes every text context while preserving raw markup only in the project', () => {
    const label = '<script>alert("bad")</script> & \'quoted\''
    const document = project([node('rectangle', { label })])
    document.title = label
    const { svg } = diagramSvg(document)
    expect(svg).not.toContain('<script>')
    expect(svg).toContain('&lt;script&gt;')
    expect(svg).toContain('&amp;')
    expect(svg).toContain('&quot;')
    expect(svg).toContain('&apos;')
    expect(parseDiagramDocument(serializeDiagramDocument(document)).nodes[0].label).toBe(label)
  })

  it('chooses readable node ink from the saved fill in either app theme', () => {
    expect(diagramTextColor('#fff')).toBe('#172033')
    expect(diagramTextColor('#000000')).toBe('#f8fafc')
    expect(diagramSvg(project([node('ellipse', { fill: '#000000' })]), false).svg).toContain('<text text-anchor="middle" fill="#f8fafc"')
    expect(diagramSvg(project(), true).svg).toContain('<text text-anchor="middle" fill="#172033"')
    expect(() => diagramTextColor('red')).toThrow('hexadecimal')
  })

  it('truncates display text with intact Unicode and preserves the complete title', () => {
    const label = '😀'.repeat(40) + '\nlast line'
    expect(wrapDiagramLabel(label, 40, 40)).toEqual(['…'])
    expect(wrapDiagramLabel('一二三四五六', 76, 70)).toEqual(['一二三四', '五六'])
    expect(wrapDiagramLabel('API service', 160, 90)).toEqual(['API service'])
    expect(wrapDiagramLabel('Client sends data', 110, 90)).toEqual(['Client', 'sends data'])
    expect(diagramSvg(project([node('diamond', { width: 40, height: 40, label })])).svg).toContain(`<title>${label}</title>`)
    expect(diagramSvg(project([node('diamond', { width: 40, height: 40, label })])).svg).toContain('…')
  })

  it('validates at export and includes zero-position strokes within the viewBox', () => {
    expect(() => diagramSvg(project([node('rectangle', { fill: 'url(https://example.com)' })]))).toThrow('hexadecimal')
    expect(diagramSvg(project([node('rectangle', { x: 0, y: 0 })])).svg).toContain('viewBox="-4 -4 ')
  })
})
