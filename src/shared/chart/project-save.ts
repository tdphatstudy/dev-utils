import { parseDiagramDocument } from '../chart-diagrams/document'
import { parseChartProject } from './project'

export interface ChartProjectSaveRequest {
  kind: 'diagram' | 'chart'
  content: string
}

export interface ChartsApi {
  /** True only after the user's native file selection has been written successfully. */
  saveProject: (request: ChartProjectSaveRequest) => Promise<boolean>
}

function invalidRequest(): never {
  throw new Error('Invalid chart project save request.')
}

export function validateChartProjectSaveRequest(value: unknown): ChartProjectSaveRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) invalidRequest()
  const keys = Reflect.ownKeys(value as object)
  if (keys.length !== 2 || keys.some((key) => key !== 'kind' && key !== 'content')) invalidRequest()
  const kind = Object.getOwnPropertyDescriptor(value, 'kind')
  const content = Object.getOwnPropertyDescriptor(value, 'content')
  if (!kind || !content || !Object.hasOwn(kind, 'value') || !Object.hasOwn(content, 'value')) invalidRequest()
  if ((kind.value !== 'diagram' && kind.value !== 'chart') || typeof content.value !== 'string') invalidRequest()
  // Parsing applies the same UTF-8, format and domain limits as opening the project.
  if (kind.value === 'diagram') parseDiagramDocument(content.value)
  else parseChartProject(content.value)
  return { kind: kind.value, content: content.value }
}
