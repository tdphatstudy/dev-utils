import {
  ChartDiagramError,
  MAX_DIAGRAM_SOURCE_LENGTH,
  MAX_DIAGRAM_STATEMENTS,
  validateDiagramSource,
  type DiagramKind
} from '@shared/chart-diagrams'

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const XLINK_NAMESPACE = 'http://www.w3.org/1999/xlink'
const MAX_SVG_LENGTH = 4 * 1024 * 1024
const MAX_SVG_DIMENSION = 8192
const SVG_TAGS = new Set([
  'svg', 'g', 'defs', 'style', 'title', 'desc', 'marker', 'clipPath', 'path',
  'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan',
  'linearGradient', 'radialGradient', 'stop', 'pattern', 'symbol', 'use', 'filter', 'feDropShadow'
])
const SECURE_CONFIG = [
  'secure', 'securityLevel', 'startOnLoad', 'suppressErrorRendering',
  'maxTextSize', 'maxEdges', 'theme', 'themeCSS', 'themeVariables', 'fontFamily',
  'htmlLabels', 'flowchart', 'sequence', 'class', 'state', 'er', 'gantt', 'layout',
  'look', 'dompurifyConfig', 'deterministicIds', 'deterministicIDSeed', 'logLevel'
]
let renderQueue = Promise.resolve()
let pendingRenders = 0
let nextRenderId = 0

function assertLocalStyle(style: string): void {
  const normalized = style.replace(/\/\*[\s\S]*?\*\//g, '')
  if (/\\|@(?:import|font-face|namespace)|expression\s*\(|(?:javascript|vbscript|data|file|https?):\s*|\/\//i.test(normalized)) {
    throw new ChartDiagramError('The rendered diagram contains unsupported resources.')
  }
  for (const match of normalized.matchAll(/url\s*\(\s*(['"]?)(.*?)\1\s*\)/gi)) {
    if (!/^#[A-Za-z_][\w:.-]*$/.test(match[2].trim())) {
      throw new ChartDiagramError('The rendered diagram contains unsupported resources.')
    }
  }
}

export function normalizeDiagramSvg(source: string, kind: DiagramKind, dark: boolean): string {
  if (source.length > MAX_SVG_LENGTH || /<!DOCTYPE|<!ENTITY|<\?/i.test(source)) {
    throw new ChartDiagramError('The rendered diagram is too large or unsupported.')
  }
  const document = new DOMParser().parseFromString(source, 'image/svg+xml')
  const svg = document.documentElement
  if (document.querySelector('parsererror') || svg.localName !== 'svg' || svg.namespaceURI !== SVG_NAMESPACE) {
    throw new ChartDiagramError('The rendered diagram is not a valid SVG image.')
  }
  for (const element of [svg, ...svg.querySelectorAll('*')]) {
    if (element.namespaceURI !== SVG_NAMESPACE || !SVG_TAGS.has(element.localName)) {
      throw new ChartDiagramError('The rendered diagram contains unsupported markup.')
    }
    if (element.localName === 'style') assertLocalStyle(element.textContent ?? '')
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.localName.toLowerCase()
      if (name.startsWith('on') || name === 'base' || name === 'target'
        || (attribute.namespaceURI && ![XLINK_NAMESPACE, 'http://www.w3.org/2000/xmlns/'].includes(attribute.namespaceURI))) {
        throw new ChartDiagramError('The rendered diagram contains unsupported markup.')
      }
      if (name === 'href') {
        if (!/^#[A-Za-z_][\w:.-]*$/.test(attribute.value)) {
          throw new ChartDiagramError('The rendered diagram contains unsupported resources.')
        }
      } else if (name === 'style' || /url\s*\(/i.test(attribute.value)) assertLocalStyle(attribute.value)
    }
  }
  const viewBox = svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number)
  if (!viewBox || viewBox.length !== 4 || !viewBox.every(Number.isFinite)
    || viewBox[2] <= 0 || viewBox[3] <= 0
    || viewBox.some((value) => Math.abs(value) > MAX_SVG_DIMENSION)) {
    throw new ChartDiagramError('Diagram dimensions are invalid or exceed 8192 pixels. Simplify the diagram.')
  }
  svg.setAttribute('viewBox', viewBox.join(' '))
  svg.setAttribute('width', String(Math.ceil(viewBox[2])))
  svg.setAttribute('height', String(Math.ceil(viewBox[3])))
  svg.setAttribute('xmlns', SVG_NAMESPACE)
  svg.setAttribute('role', 'img')
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.setAttribute('style', `background-color:${dark ? '#1c1c1e' : '#ffffff'};font-family:Arial,sans-serif`)
  for (const title of svg.querySelectorAll(':scope > title')) title.remove()
  const title = document.createElementNS(SVG_NAMESPACE, 'title')
  title.setAttribute('id', `${svg.getAttribute('id') ?? 'diagram'}-export-title`)
  title.textContent = `${kind} diagram`
  svg.prepend(title)
  svg.setAttribute('aria-labelledby', title.getAttribute('id')!)
  return new XMLSerializer().serializeToString(svg)
}

async function renderValidatedDiagram(source: string, kind: DiagramKind, dark: boolean): Promise<string> {
  const mermaid = (await import('mermaid')).default
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    secure: SECURE_CONFIG,
    htmlLabels: false,
    suppressErrorRendering: true,
    logLevel: 'fatal',
    theme: dark ? 'dark' : 'default',
    fontFamily: 'Arial, sans-serif',
    layout: 'dagre',
    look: 'classic',
    maxTextSize: MAX_DIAGRAM_SOURCE_LENGTH,
    maxEdges: MAX_DIAGRAM_STATEMENTS,
    flowchart: { htmlLabels: false, useMaxWidth: false, defaultRenderer: 'dagre-wrapper' },
    sequence: { useMaxWidth: false },
    class: { useMaxWidth: false },
    state: { useMaxWidth: false },
    er: { useMaxWidth: false },
    gantt: { useMaxWidth: false }
  })
  let parsed = false
  try {
    parsed = Boolean(await mermaid.parse(source, { suppressErrors: true }))
  } catch {
    parsed = false
  }
  if (!parsed) throw new ChartDiagramError('Diagram syntax is invalid. Check the source or load an example.')
  const container = document.createElement('div')
  container.setAttribute('aria-hidden', 'true')
  container.inert = true
  container.style.cssText = 'position:fixed;left:-32768px;top:0;width:1600px;visibility:hidden;pointer-events:none;font-family:Arial,sans-serif;'
  document.body.append(container)
  try {
    const { svg } = await mermaid.render(`devfusion-diagram-${++nextRenderId}`, source, container)
    return normalizeDiagramSvg(svg, kind, dark)
  } catch (error) {
    if (error instanceof ChartDiagramError) throw error
    throw new ChartDiagramError('The diagram could not be rendered. Simplify the source and try again.')
  } finally {
    container.remove()
  }
}

export async function renderDiagram(source: string, kind: DiagramKind, dark: boolean): Promise<string> {
  const validated = validateDiagramSource(source, kind)
  if (pendingRenders >= 2) throw new ChartDiagramError('A diagram is already rendering. Wait before trying again.')
  pendingRenders++
  const job = renderQueue.then(() => renderValidatedDiagram(validated, kind, dark))
  renderQueue = job.then(() => undefined, () => undefined)
  return job.finally(() => { pendingRenders-- })
}
