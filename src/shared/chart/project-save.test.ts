import { describe, expect, it } from 'vitest'
import { diagramExampleDocument, serializeDiagramDocument } from '../chart-diagrams/document'
import { chartExample } from './examples'
import { serializeChartProject } from './project'
import { validateChartProjectSaveRequest } from './project-save'

describe('typed chart project saves', () => {
  it('accepts chart and diagram projects while preserving exactly the requested file bytes', () => {
    const chart = { kind: 'chart' as const, content: serializeChartProject(chartExample('line')) }
    const diagram = { kind: 'diagram' as const, content: '\uFEFF' + serializeDiagramDocument(diagramExampleDocument()) + '\n' }
    expect(validateChartProjectSaveRequest(chart)).toEqual(chart)
    expect(validateChartProjectSaveRequest(diagram)).toEqual(diagram)
    expect(validateChartProjectSaveRequest(chart)).not.toBe(chart)
  })

  it.each([
    null, [], {}, { kind: 'unknown', content: '{}' }, { kind: 'chart', content: 123 },
    { kind: 'diagram' }, { kind: 'diagram', content: '{}', path: 'C:\\unexpected.json' },
    { kind: 'diagram', content: '{}', filename: 'chosen.json' }
  ])('refuses invalid payloads and arbitrary file parameters %j', (value) => {
    expect(() => validateChartProjectSaveRequest(value)).toThrow('Invalid chart project save request')
  })

  it('refuses mismatched project kind, corrupt content and excessive content', () => {
    const chart = serializeChartProject(chartExample('line'))
    const diagram = serializeDiagramDocument(diagramExampleDocument())
    expect(() => validateChartProjectSaveRequest({ kind: 'chart', content: diagram })).toThrow()
    expect(() => validateChartProjectSaveRequest({ kind: 'diagram', content: chart })).toThrow()
    expect(() => validateChartProjectSaveRequest({ kind: 'chart', content: '{broken' })).toThrow()
    expect(() => validateChartProjectSaveRequest({ kind: 'diagram', content: ' '.repeat(1024 * 1024 + 1) })).toThrow('1 MiB')
    expect(() => validateChartProjectSaveRequest({ kind: 'chart', content: ' '.repeat(1024 * 1024 + 1) })).toThrow()
  })

  it('never invokes a payload getter or accepts custom prototypes', () => {
    let called = false
    const value = Object.defineProperty({ kind: 'diagram' }, 'content', { get() { called = true; return '{}' } })
    expect(() => validateChartProjectSaveRequest(value)).toThrow('Invalid chart project save request')
    expect(called).toBe(false)
    expect(() => validateChartProjectSaveRequest(Object.create({ kind: 'chart', content: '{}' }))).toThrow()
  })
})
