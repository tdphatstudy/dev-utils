import { ChartDiagramError, DIAGRAM_KINDS, MAX_DIAGRAM_SOURCE_LENGTH, type DiagramKind } from './index'

export const DIAGRAM_SHAPES = ['rectangle', 'rounded', 'ellipse', 'diamond', 'database', 'note'] as const
export type DiagramShape = typeof DIAGRAM_SHAPES[number]

export interface DiagramNode {
  id: string
  shape: DiagramShape
  x: number
  y: number
  width: number
  height: number
  label: string
  fill: string
  stroke: string
}

export interface DiagramEdge {
  id: string
  from: string
  to: string
  label: string
}

export interface DiagramDocument {
  format: 'devfusion.diagram'
  version: 1
  title: string
  nodes: DiagramNode[]
  edges: DiagramEdge[]
  source?: { kind: DiagramKind; text: string }
}

export const MAX_DIAGRAM_NODES = 150
export const MAX_DIAGRAM_EDGES = 200
export const MAX_DIAGRAM_DOCUMENT_BYTES = 1024 * 1024
const MAX_DIAGRAM_SVG_BYTES = 2 * 1024 * 1024
const INVALID_TEXT = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uD800-\uDFFF\uFFFE\uFFFF]/u
const COLOR = /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i
const ID = /^[a-z\d][a-z\d_-]{0,79}$/i
const NODE_KEYS = ['id', 'shape', 'x', 'y', 'width', 'height', 'label', 'fill', 'stroke']
const EDGE_KEYS = ['id', 'from', 'to', 'label']
const encoder = new TextEncoder()

function fail(message: string): never {
  throw new ChartDiagramError(message)
}

/** Accept data records only, so validation never invokes an input object's getters. */
function record(value: unknown, keys: string[], optional: string[] = []): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Diagram project contains an invalid object.')
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) fail('Diagram project contains an invalid object.')
  const descriptors = Object.getOwnPropertyDescriptors(value)
  if (Reflect.ownKeys(value).some((key) => typeof key !== 'string' || (!keys.includes(key) && !optional.includes(key)))) {
    fail('Diagram project contains unsupported fields.')
  }
  for (const key of keys) if (!Object.hasOwn(descriptors, key)) fail(`Diagram project is missing ${key}.`)
  const result: Record<string, unknown> = Object.create(null)
  for (const [key, descriptor] of Object.entries(descriptors)) {
    if (!Object.hasOwn(descriptor, 'value')) fail('Diagram project must contain plain data.')
    result[key] = descriptor.value
  }
  return result
}

function text(value: unknown, name: string, maximum: number): string {
  if (typeof value !== 'string' || value.length > maximum) fail(`${name} exceeds ${maximum} characters or is not text.`)
  if (INVALID_TEXT.test(value)) fail(`${name} contains unsupported control characters.`)
  return value
}

function identifier(value: unknown): string {
  const result = text(value, 'Diagram ID', 80)
  if (!ID.test(result)) fail('Diagram IDs must contain letters, numbers, underscores or hyphens.')
  return result
}

function number(value: unknown, name: string, minimum: number, maximum: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    fail(`${name} must be between ${minimum} and ${maximum}.`)
  }
  return value
}

function color(value: unknown): string {
  if (typeof value !== 'string' || !COLOR.test(value)) fail('Diagram colors must use hexadecimal values.')
  return value
}

function array(value: unknown, name: string, maximum: number): unknown[] {
  if (!Array.isArray(value) || value.length > maximum) fail(`${name} must contain at most ${maximum} items.`)
  if (Object.getPrototypeOf(value) !== Array.prototype) fail(`${name} must contain plain data.`)
  const keys = Reflect.ownKeys(value)
  if (keys.length !== value.length + 1) fail(`${name} must contain plain data.`)
  const result: unknown[] = []
  for (let index = 0; index < value.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index))
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) fail(`${name} must contain plain data.`)
    result.push(descriptor.value)
  }
  return result
}

/** Returns a detached, bounded project without changing its labels or source bytes. */
export function validateDiagramDocument(value: unknown): DiagramDocument {
  const input = record(value, ['format', 'version', 'title', 'nodes', 'edges'], ['source'])
  if (input.format !== 'devfusion.diagram' || input.version !== 1) fail('Unsupported diagram project format or version.')
  const ids = new Set<string>()
  const nodes = array(input.nodes, 'Diagram nodes', MAX_DIAGRAM_NODES).map((value): DiagramNode => {
    const node = record(value, NODE_KEYS)
    const id = identifier(node.id)
    if (ids.has(id)) fail('Diagram project contains duplicate IDs.')
    ids.add(id)
    if (!DIAGRAM_SHAPES.includes(node.shape as DiagramShape)) fail('Choose a supported diagram shape.')
    return {
      id, shape: node.shape as DiagramShape,
      x: number(node.x, 'Node X', 0, 5000), y: number(node.y, 'Node Y', 0, 5000),
      width: number(node.width, 'Node width', 40, 1200), height: number(node.height, 'Node height', 40, 1200),
      label: text(node.label, 'Node label', 2000), fill: color(node.fill), stroke: color(node.stroke)
    }
  })
  const nodeIds = new Set(ids)
  const edges = array(input.edges, 'Diagram connections', MAX_DIAGRAM_EDGES).map((value): DiagramEdge => {
    const edge = record(value, EDGE_KEYS)
    const id = identifier(edge.id)
    if (ids.has(id)) fail('Diagram project contains duplicate IDs.')
    ids.add(id)
    const from = identifier(edge.from)
    const to = identifier(edge.to)
    if (!nodeIds.has(from) || !nodeIds.has(to)) fail('A diagram connection references a missing shape.')
    if (from === to) fail('Connect two different shapes. Self connections are not supported.')
    return { id, from, to, label: text(edge.label, 'Connection label', 500) }
  })
  const result: DiagramDocument = {
    format: 'devfusion.diagram', version: 1, title: text(input.title, 'Diagram title', 160), nodes, edges
  }
  if (Object.hasOwn(input, 'source')) {
    const source = record(input.source, ['kind', 'text'])
    if (!DIAGRAM_KINDS.includes(source.kind as DiagramKind)) fail('Choose a supported source diagram type.')
    if (typeof source.text !== 'string') fail('Diagram source must be text.')
    text(source.text, 'Diagram source', MAX_DIAGRAM_SOURCE_LENGTH)
    if (encoder.encode(source.text).byteLength > MAX_DIAGRAM_SOURCE_LENGTH) fail('Diagram source exceeds 16 KiB.')
    result.source = { kind: source.kind as DiagramKind, text: source.text }
  }
  if (encoder.encode(JSON.stringify(result)).byteLength > MAX_DIAGRAM_DOCUMENT_BYTES) fail('Diagram project exceeds 1 MiB.')
  return result
}

export function parseDiagramDocument(source: string): DiagramDocument {
  if (typeof source !== 'string' || source.length > MAX_DIAGRAM_DOCUMENT_BYTES
    || encoder.encode(source).byteLength > MAX_DIAGRAM_DOCUMENT_BYTES) fail('Diagram project exceeds 1 MiB.')
  let value: unknown
  try { value = JSON.parse(source.replace(/^\uFEFF/, '')) } catch { fail('Diagram project is not valid JSON.') }
  return validateDiagramDocument(value)
}

export function serializeDiagramDocument(document: DiagramDocument): string {
  const validated = validateDiagramDocument(document)
  const pretty = JSON.stringify(validated, null, 2)
  // A valid compact project must remain saveable even when indentation takes it over the limit.
  return encoder.encode(pretty).byteLength <= MAX_DIAGRAM_DOCUMENT_BYTES ? pretty : JSON.stringify(validated)
}

export function emptyDiagramDocument(): DiagramDocument {
  return { format: 'devfusion.diagram', version: 1, title: 'Untitled diagram', nodes: [], edges: [] }
}

export function diagramExampleDocument(): DiagramDocument {
  const make = (id: string, shape: DiagramShape, x: number, y: number, label: string, fill = '#dbeafe'): DiagramNode => ({
    id, shape, x, y, width: 160, height: 90, label, fill, stroke: '#2563eb'
  })
  return {
    format: 'devfusion.diagram', version: 1, title: 'API request flow',
    nodes: [
      make('client', 'rounded', 80, 180, 'Client'), make('api', 'rectangle', 320, 180, 'API service'),
      make('valid', 'diamond', 560, 180, 'Valid?', '#fef3c7'),
      make('database', 'database', 800, 80, 'Database', '#dcfce7'),
      make('error', 'note', 800, 280, 'Validation error', '#fee2e2')
    ],
    edges: [
      { id: 'client-api', from: 'client', to: 'api', label: '' },
      { id: 'api-valid', from: 'api', to: 'valid', label: '' },
      { id: 'valid-database', from: 'valid', to: 'database', label: 'Yes' },
      { id: 'valid-error', from: 'valid', to: 'error', label: 'No' }
    ]
  }
}

export function nodeBounds(nodes: readonly DiagramNode[]): { minX: number; minY: number; maxX: number; maxY: number } {
  if (!nodes.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  return {
    minX: Math.min(...nodes.map((node) => node.x)), minY: Math.min(...nodes.map((node) => node.y)),
    maxX: Math.max(...nodes.map((node) => node.x + node.width)),
    maxY: Math.max(...nodes.map((node) => node.y + node.height))
  }
}

function quadraticOuter(a: number, b: number, c: number): number {
  return (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a)
}

/** Intersection of a ray from a shape's centre with its visible outline. */
function boundary(node: DiagramNode, dx: number, dy: number): { x: number; y: number } {
  const a = node.width / 2
  const b = node.height / 2
  const rect = Math.min(dx ? a / Math.abs(dx) : Infinity, dy ? b / Math.abs(dy) : Infinity)
  let t = rect
  if (node.shape === 'ellipse') t = 1 / Math.sqrt((dx / a) ** 2 + (dy / b) ** 2)
  if (node.shape === 'diamond') t = 1 / (Math.abs(dx) / a + Math.abs(dy) / b)
  if (node.shape === 'rounded') {
    const radius = Math.min(14, a, b)
    if (Math.abs(dx * rect) > a - radius && Math.abs(dy * rect) > b - radius) {
      const cx = Math.sign(dx) * (a - radius)
      const cy = Math.sign(dy) * (b - radius)
      t = quadraticOuter(dx * dx + dy * dy, -2 * (dx * cx + dy * cy), cx * cx + cy * cy - radius * radius)
    }
  }
  if (node.shape === 'database') {
    const cap = Math.min(16, node.height / 6)
    if (Math.abs(dy * rect) > b - cap) {
      const cy = Math.sign(dy) * (b - cap)
      t = quadraticOuter((dx / a) ** 2 + (dy / cap) ** 2, -2 * dy * cy / (cap * cap), (cy / cap) ** 2 - 1)
    }
  }
  if (node.shape === 'note') {
    const fold = Math.min(20, node.width / 4, node.height / 4)
    // The cut top-right corner lies on x - y = halfWidth + halfHeight - fold.
    if (dx > 0 && dy < 0 && dx * rect - dy * rect > a + b - fold) t = (a + b - fold) / (dx - dy)
  }
  return { x: node.x + a + dx * t, y: node.y + b + dy * t }
}

export function diagramEdgePoints(from: DiagramNode, to: DiagramNode): { x1: number; y1: number; x2: number; y2: number } {
  let dx = to.x + to.width / 2 - from.x - from.width / 2
  const dy = to.y + to.height / 2 - from.y - from.height / 2
  if (dx === 0 && dy === 0) dx = 1
  const start = boundary(from, dx, dy)
  const end = boundary(to, -dx, -dy)
  return { x1: start.x, y1: start.y, x2: end.x, y2: end.y }
}

/** Conservative Unicode wrapping keeps SVG labels within the available shape. */
export function wrapDiagramLabel(label: string, width: number, height: number): string[] {
  const available = Math.max(14, width - 20)
  const advance = (character: string): number => /[^\u0020-\u007E]/u.test(character) || /[MW@]/.test(character) ? 14
    : /[A-Z]/.test(character) ? 10 : character === ' ' ? 4.5 : 8.5
  const maximum = Math.max(1, Math.floor(Math.max(18, height - 16) / 18))
  const lines: string[] = []
  for (const paragraph of label.replace(/\r\n?/g, '\n').split('\n')) {
    const chars = Array.from(paragraph.replace(/\t/g, '  '))
    if (!chars.length) lines.push('')
    for (let offset = 0; offset < chars.length;) {
      let end = offset
      let used = 0
      let space = -1
      while (end < chars.length && used + advance(chars[end]) <= available) {
        used += advance(chars[end])
        if (chars[end] === ' ') space = end
        end++
      }
      if (end === offset) end++
      if (end < chars.length && space > offset) end = space
      lines.push(chars.slice(offset, end).join('').trimEnd())
      offset = end
      while (chars[offset] === ' ') offset++
    }
  }
  if (lines.length > maximum) {
    lines.length = maximum
    const last = Array.from(lines[maximum - 1])
    while (last.length && last.reduce((sum, character) => sum + advance(character), 14) > available) last.pop()
    lines[maximum - 1] = last.join('').trimEnd() + '…'
  }
  return lines
}

export function diagramNodeLabelLines(node: DiagramNode): string[] {
  const width = node.width * (node.shape === 'diamond' ? 0.5 : node.shape === 'ellipse' ? 0.7 : 1)
  const height = node.height * (node.shape === 'diamond' ? 0.5 : node.shape === 'ellipse' ? 0.7 : node.shape === 'database' ? 0.6 : 1)
  return wrapDiagramLabel(node.label, width, height)
}

export function diagramEdgeLabelLayout(edge: DiagramEdge, points: ReturnType<typeof diagramEdgePoints>): { x: number; y: number; width: number; height: number; lines: string[] } {
  const lines = wrapDiagramLabel(edge.label, 216, 72)
  const width = Math.max(...lines.map((line) => Array.from(line).length)) * 14 + 12
  const height = lines.length * 18 + 8
  return { x: Math.max(width / 2 + 4, (points.x1 + points.x2) / 2), y: Math.max(height / 2 + 4, (points.y1 + points.y2) / 2), width, height, lines }
}

export function diagramDocumentBounds(document: DiagramDocument): { width: number; height: number } {
  const bounds = nodeBounds(document.nodes)
  let width = Math.max(1000, bounds.maxX + 40)
  let height = Math.max(700, bounds.maxY + 40)
  const nodes = new Map(document.nodes.map((node) => [node.id, node]))
  for (const edge of document.edges) {
    const from = nodes.get(edge.from)
    const to = nodes.get(edge.to)
    if (!edge.label || !from || !to) continue
    const label = diagramEdgeLabelLayout(edge, diagramEdgePoints(from, to))
    width = Math.max(width, label.x + label.width / 2 + 40)
    height = Math.max(height, label.y + label.height / 2 + 40)
  }
  return { width: Math.ceil(width), height: Math.ceil(height) }
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]!)
}

export function diagramTextColor(fill: string): string {
  color(fill)
  const hex = fill.length === 4 ? fill.slice(1).split('').map((digit) => digit + digit).join('') : fill.slice(1, 7)
  const linear = [0, 2, 4].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722 > 0.179 ? '#172033' : '#f8fafc'
}

const f = (value: number): string => String(Math.round(value * 1000) / 1000)

function labelSvg(lines: string[], x: number, y: number, color: string): string {
  return `<text text-anchor="middle" fill="${color}" font-family="Arial, sans-serif" font-size="14">${lines.map((line, index) => `<tspan x="${f(x)}" y="${f(y - (lines.length - 1) * 9 + index * 18)}">${escapeXml(line)}</tspan>`).join('')}</text>`
}

export function diagramSvg(input: DiagramDocument, dark = false): { svg: string; width: number; height: number } {
  const document = validateDiagramDocument(input)
  const { width, height } = diagramDocumentBounds(document)
  const ink = dark ? '#e2e8f0' : '#334155'
  const background = dark ? '#111827' : '#ffffff'
  const nodes = new Map(document.nodes.map((node) => [node.id, node]))
  const edges = document.edges.map((edge) => {
    const points = diagramEdgePoints(nodes.get(edge.from)!, nodes.get(edge.to)!)
    const line = `<path d="M ${f(points.x1)} ${f(points.y1)} L ${f(points.x2)} ${f(points.y2)}" fill="none" stroke="${ink}" stroke-width="2" marker-end="url(#diagram-arrow)"/>`
    if (!edge.label) return line
    const label = diagramEdgeLabelLayout(edge, points)
    return line + `<g><title>${escapeXml(edge.label)}</title><rect x="${f(label.x - label.width / 2)}" y="${f(label.y - label.height / 2)}" width="${label.width}" height="${label.height}" rx="4" fill="${background}"/>${labelSvg(label.lines, label.x, label.y + 5, ink)}</g>`
  }).join('')
  const shapes = document.nodes.map((node) => {
    const { x, y, width: w, height: h } = node
    const style = `fill="${node.fill}" stroke="${node.stroke}" stroke-width="2"`
    let shape: string
    if (node.shape === 'ellipse') shape = `<ellipse cx="${f(x + w / 2)}" cy="${f(y + h / 2)}" rx="${f(w / 2)}" ry="${f(h / 2)}" ${style}/>`
    else if (node.shape === 'diamond') shape = `<polygon points="${f(x + w / 2)},${f(y)} ${f(x + w)},${f(y + h / 2)} ${f(x + w / 2)},${f(y + h)} ${f(x)},${f(y + h / 2)}" ${style}/>`
    else if (node.shape === 'database') {
      const cap = Math.min(16, h / 6)
      shape = `<path d="M ${f(x)} ${f(y + cap)} A ${f(w / 2)} ${f(cap)} 0 0 1 ${f(x + w)} ${f(y + cap)} L ${f(x + w)} ${f(y + h - cap)} A ${f(w / 2)} ${f(cap)} 0 0 1 ${f(x)} ${f(y + h - cap)} Z" ${style}/><path d="M ${f(x)} ${f(y + cap)} A ${f(w / 2)} ${f(cap)} 0 0 0 ${f(x + w)} ${f(y + cap)}" fill="none" stroke="${node.stroke}" stroke-width="2"/>`
    } else if (node.shape === 'note') {
      const fold = Math.min(20, w / 4, h / 4)
      shape = `<path d="M ${f(x)} ${f(y)} H ${f(x + w - fold)} L ${f(x + w)} ${f(y + fold)} V ${f(y + h)} H ${f(x)} Z" ${style}/><path d="M ${f(x + w - fold)} ${f(y)} V ${f(y + fold)} H ${f(x + w)}" fill="none" stroke="${node.stroke}" stroke-width="2"/>`
    } else shape = `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${node.shape === 'rounded' ? 14 : 0}" ${style}/>`
    return `<g><title>${escapeXml(node.label)}</title>${shape}${labelSvg(diagramNodeLabelLines(node), x + w / 2, y + h / 2 + 5, diagramTextColor(node.fill))}</g>`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="-4 -4 ${width + 4} ${height + 4}" role="img"><title>${escapeXml(document.title)}</title><defs><marker id="diagram-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 Z" fill="${ink}"/></marker></defs><rect x="-4" y="-4" width="${width + 4}" height="${height + 4}" fill="${background}"/>${edges}${shapes}</svg>`
  if (encoder.encode(svg).byteLength > MAX_DIAGRAM_SVG_BYTES) fail('Diagram export exceeds 2 MiB. Reduce the labels.')
  return { svg, width, height }
}
