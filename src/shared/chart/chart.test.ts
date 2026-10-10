import { describe, expect, it } from 'vitest'
import {
  CHART_KINDS, CHART_LIMITS, ChartDataError, buildChartModel, chartExample, chartTableToJson, defaultChartConfig,
  parseChartInput, parseChartProject, serializeChartProject, summarizeChartBox, toChartCsv, validateChartConfig,
  validateChartProject, validateChartTable, type ChartConfig, type ChartErrorCode, type ChartTable
} from './index'

const metrics: ChartTable = { columns: ['release', 'latency', 'errors'], rows: [['v1', 12, 3], ['v2', 8, 1], ['v3', 6, 0]] }
const config = (table: ChartTable, changes: Partial<ChartConfig> = {}): ChartConfig => ({ ...defaultChartConfig(table), ...changes })

function fails(action: () => unknown, code: ChartErrorCode): void {
  try { action() } catch (error) {
    expect(error).toBeInstanceOf(ChartDataError)
    expect((error as ChartDataError).code).toBe(code)
    return
  }
  throw new Error(`Expected ${code}`)
}

describe('bounded chart imports', () => {
  it('preserves JSON scalar types, column order and null without numeric coercion', () => {
    expect(parseChartInput('[{"id":"001","value":3,"optional":null},{"optional":4,"value":5,"id":"002"}]', 'json')).toEqual({
      columns: ['id', 'value', 'optional'], rows: [['001', 3, null], ['002', 5, 4]]
    })
  })

  it('keeps valid Unicode and text markup while refusing strings that cannot form a valid SVG', () => {
    expect(parseChartInput(JSON.stringify([{ label: '😀 Tiếng Việt العربية <script>\t\n', value: 1 }]), 'json').rows[0][0]).toBe('😀 Tiếng Việt العربية <script>\t\n')
    for (const label of ['\u0000', '\u000B', '\uD800', '\uDC00', '\uFFFE']) fails(() => parseChartInput(JSON.stringify([{ label, value: 1 }]), 'json'), 'INVALID_VALUE')
    fails(() => validateChartConfig(metrics, { ...config(metrics), title: '\u0000' }), 'INVALID_CONFIG')
  })

  it.each(['[]', '', ' \n\t'])('reports empty input %j', text => fails(() => parseChartInput(text, 'json'), 'EMPTY_DATA'))

  it.each(['{', '[', 'undefined', '[1,]'])('reports malformed JSON %j', text => fails(() => parseChartInput(text, 'json'), 'INVALID_JSON'))

  it.each(['{}', '[1]', '[null]', '[[]]', '[{"a":1},{"b":2}]', '[{"a":1},{"a":2,"b":3}]'])('rejects nonrectangular JSON %j', text => fails(() => parseChartInput(text, 'json'), 'INVALID_TABLE'))

  it.each(['[{"value":true}]', '[{"value":{}}]', '[{"value":[]}]', '[{"value":1e999}]', '[{"value":1000000000001}]'])('rejects unsupported JSON cells %j', text => fails(() => parseChartInput(text, 'json'), 'INVALID_VALUE'))

  it.each(['__proto__', 'constructor', 'prototype'])('rejects prototype-bearing column %s', key => {
    fails(() => parseChartInput(`[{"${key}":"data","value":1}]`, 'json'), 'INVALID_TABLE')
    expect(({} as Record<string, unknown>).data).toBeUndefined()
  })

  it('enforces input, row, column, header and cell limits at exact boundaries', () => {
    fails(() => parseChartInput('x'.repeat(CHART_LIMITS.inputChars + 1), 'csv'), 'INPUT_TOO_LARGE')
    expect(validateChartTable({ columns: ['x'], rows: Array.from({ length: 5000 }, () => [1]) }).rows).toHaveLength(5000)
    fails(() => validateChartTable({ columns: ['x'], rows: Array.from({ length: 5001 }, () => [1]) }), 'INPUT_TOO_LARGE')
    const columns = Array.from({ length: 24 }, (_, index) => `c${index}`)
    expect(validateChartTable({ columns, rows: [columns] }).columns).toHaveLength(24)
    fails(() => validateChartTable({ columns: [...columns, 'overflow'], rows: [[]] }), 'INPUT_TOO_LARGE')
    expect(parseChartInput(JSON.stringify([{ ['h'.repeat(80)]: 'v'.repeat(200) }]), 'json').rows[0][0]).toHaveLength(200)
    fails(() => parseChartInput(JSON.stringify([{ ['h'.repeat(81)]: 1 }]), 'json'), 'INVALID_TABLE')
    fails(() => parseChartInput(JSON.stringify([{ value: 'v'.repeat(201) }]), 'json'), 'INVALID_VALUE')
  })

  it('caps UTF-8 bytes for Unicode imports and rejects exports that cannot re-import', () => {
    const oversized = '界'.repeat(Math.floor(CHART_LIMITS.inputChars / 3) + 1)
    expect(oversized.length).toBeLessThan(CHART_LIMITS.inputChars)
    fails(() => parseChartInput(oversized, 'json'), 'INPUT_TOO_LARGE')
    fails(() => parseChartProject(oversized), 'INPUT_TOO_LARGE')
    const table: ChartTable = { columns: ['label', 'value'], rows: Array.from({ length: 2000 }, (_, index) => [`${index}${'界'.repeat(195)}`, 1]) }
    fails(() => toChartCsv(table), 'INPUT_TOO_LARGE')
    fails(() => chartTableToJson(table), 'INPUT_TOO_LARGE')
    fails(() => serializeChartProject({ format: 'devfusion.chart', version: 1, table, config: config(table) }), 'INPUT_TOO_LARGE')
    const boundary: ChartTable = { columns: ['label'], rows: [['=' + 'x'.repeat(199)]] }
    fails(() => toChartCsv(boundary, { neutralizeFormulas: true }), 'INPUT_TOO_LARGE')
  })

  it('validates runtime tables including numeric bounds and unknown properties', () => {
    for (const value of [NaN, Infinity, -Infinity, 1e13, true, undefined, {}]) {
      fails(() => validateChartTable({ columns: ['x'], rows: [[value]] }), 'INVALID_VALUE')
    }
    fails(() => validateChartTable({ columns: ['x'], rows: Array(1) }), 'INVALID_TABLE')
    fails(() => validateChartTable({ columns: ['x'], rows: [Array(1)] }), 'INVALID_VALUE')
    for (const table of [{ columns: ['x', 'x'], rows: [[1, 2]] }, { columns: [''], rows: [[1]] }, { columns: ['x'], rows: [[1, 2]] }, { columns: ['x'], rows: [[1]], option: true }]) {
      fails(() => validateChartTable(table), 'INVALID_TABLE')
    }
  })

  it('parses quoted CSV, escaped quotes, CRLF, embedded newlines and a UTF-8 BOM', () => {
    expect(parseChartInput('\uFEFFlabel,value,missing\r\n"hello, \"\"dev\"\"",1,\r\n"two\nlines",-2.5e2,""\r\n', 'csv')).toEqual({
      columns: ['label', 'value', 'missing'], rows: [['hello, "dev"', 1, null], ['two\nlines', -250, '']]
    })
  })

  it('keeps quoted numeric identifiers, leading zeros and whitespace as text', () => {
    expect(parseChartInput('id,value\n"123",12\n001,2\n 12,3\n0x10,4\nNaN,5\n+3,6\n.5,7', 'csv').rows).toEqual([
      ['123', 12], ['001', 2], [' 12', 3], ['0x10', 4], ['NaN', 5], ['+3', 6], ['.5', 7]
    ])
  })

  it.each(['a,b\n"unclosed,1', 'a,b\n"closed"x,1', 'a,b\nx"y,1', 'a,b\n"a""b"x,1'])('refuses malformed CSV without dropping data %j', text => fails(() => parseChartInput(text, 'csv'), 'INVALID_CSV'))

  it('refuses blank rows, absent rows, duplicate headers and ragged CSV', () => {
    fails(() => parseChartInput('a,b\n1,2\n\n', 'csv'), 'INVALID_TABLE')
    fails(() => parseChartInput('a,b\n', 'csv'), 'EMPTY_DATA')
    fails(() => parseChartInput('a,a\n1,2', 'csv'), 'INVALID_TABLE')
    fails(() => parseChartInput('a,b\n1', 'csv'), 'INVALID_TABLE')
    fails(() => parseChartInput('a,b\n1,2,3', 'csv'), 'INVALID_TABLE')
    fails(() => parseChartInput('a,b\n1,1e999', 'csv'), 'INVALID_VALUE')
  })

  it('round-trips CSV strings, formulas, null, empty text and numbers without type loss', () => {
    const table: ChartTable = { columns: ['"label', 'value', 'optional'], rows: [['001', -0, null], ['=A1+1', 1.5, ''], ['<script>\ncomma,quote"', 1e12, '12']] }
    expect(parseChartInput(toChartCsv(table), 'csv')).toEqual(table)
    expect(parseChartInput(chartTableToJson(table), 'json').rows[1]).toEqual(table.rows[1])
  })

  it('offers explicit spreadsheet formula protection without modifying default export', () => {
    const table: ChartTable = { columns: ['=formula', 'value'], rows: [['=SUM(1,2)', 1], [' @cmd', 2], ['-20', 3], ['safe', -4], ['\uFEFF=1+1', 5]] }
    expect(parseChartInput(toChartCsv(table), 'csv')).toEqual(table)
    expect(parseChartInput(toChartCsv(table, { neutralizeFormulas: true }), 'csv')).toEqual({
      columns: ["'=formula", 'value'], rows: [["'=SUM(1,2)", 1], ["' @cmd", 2], ["'-20", 3], ['safe', -4], ["'\uFEFF=1+1", 5]]
    })
  })
})

describe('chart mapping correctness', () => {
  it.each(CHART_KINDS)('builds a compatible example for %s and round-trips the project', kind => {
    const project = chartExample(kind)
    expect(buildChartModel(project.table, project.config).kind).toBe(kind)
    expect(parseChartProject(serializeChartProject(project))).toEqual(project)
  })

  it('preserves categorical row order and one series per mapped numeric column', () => {
    expect(buildChartModel(metrics, config(metrics))).toEqual({
      kind: 'line', categories: ['v1', 'v2', 'v3'], series: [{ name: 'latency', values: [12, 8, 6] }, { name: 'errors', values: [3, 1, 0] }]
    })
  })

  it('uses null only as a visible line/area gap, never zero or an omitted row', () => {
    const table: ChartTable = { columns: ['x', 'y'], rows: [['a', 1], ['b', null], ['c', 3]] }
    for (const kind of ['line', 'area'] as const) {
      const model = buildChartModel(table, config(table, { kind }))
      if ('categories' in model && 'series' in model) expect(model.series[0].values).toEqual([1, null, 3])
    }
    for (const kind of ['bar', 'stacked-bar', 'pie', 'radar', 'histogram', 'boxplot'] as const) fails(() => buildChartModel(table, config(table, { kind })), 'INCOMPATIBLE_MAPPING')
    fails(() => buildChartModel({ columns: ['x', 'y'], rows: [['a', null]] }, { ...config(table), y: ['y'] }), 'INCOMPATIBLE_MAPPING')
  })

  it('refuses numeric-looking strings for measures rather than coercing them', () => {
    const table: ChartTable = { columns: ['x', 'y'], rows: [['a', '12']] }
    fails(() => buildChartModel(table, config(table, { x: 'x', y: ['y'] })), 'INCOMPATIBLE_MAPPING')
  })

  it('rejects duplicate categories including labels that stringify identically', () => {
    const table: ChartTable = { columns: ['x', 'y'], rows: [[1, 2], ['1', 3]] }
    for (const kind of ['line', 'bar', 'pie', 'radar'] as const) fails(() => buildChartModel(table, config(table, { kind, x: 'x', y: ['y'] })), 'DUPLICATE_CATEGORY')
  })

  it('allows negative Cartesian values but rejects negative parts, radar scores and bubble sizes', () => {
    const table: ChartTable = { columns: ['x', 'y'], rows: [['a', -1], ['b', 2], ['c', 3]] }
    expect(buildChartModel(table, config(table, { kind: 'bar' })).kind).toBe('bar')
    for (const kind of ['pie', 'donut', 'radar'] as const) fails(() => buildChartModel(table, config(table, { kind })), 'NEGATIVE_VALUE')
    const xy: ChartTable = { columns: ['x', 'y', 'size'], rows: [[-1, -2, -3]] }
    fails(() => buildChartModel(xy, config(xy, { kind: 'bubble', x: 'x', y: ['y'], size: 'size' })), 'NEGATIVE_VALUE')
  })

  it('refuses an all-zero pie instead of presenting equal slices', () => {
    const table: ChartTable = { columns: ['name', 'value'], rows: [['a', 0], ['b', 0]] }
    fails(() => buildChartModel(table, config(table, { kind: 'pie' })), 'INCOMPATIBLE_MAPPING')
  })

  it('requires at least three distinct radar axes to form a meaningful polygon', () => {
    for (const rows of [[['a', 1]], [['a', 1], ['b', 2]]] as ChartTable['rows'][]) {
      const table: ChartTable = { columns: ['axis', 'value'], rows }
      fails(() => buildChartModel(table, config(table, { kind: 'radar' })), 'INCOMPATIBLE_MAPPING')
    }
  })

  it('retains grouped XY coordinate order, repeated coordinates and actual sizes', () => {
    const table: ChartTable = { columns: ['x', 'y', 'size', 'group'], rows: [[1, 2, 100, 'A'], [1, 2, 0, 'B'], [3, 4, 25, 'A']] }
    expect(buildChartModel(table, config(table, { kind: 'bubble', x: 'x', y: ['y'], size: 'size', group: 'group' }))).toEqual({
      kind: 'bubble', series: [{ name: 'A', points: [{ x: 1, y: 2, size: 100 }, { x: 3, y: 4, size: 25 }] }, { name: 'B', points: [{ x: 1, y: 2, size: 0 }] }]
    })
  })

  it('maps sparse heatmap cells without inventing zero values', () => {
    const table: ChartTable = { columns: ['day', 'service', 'value'], rows: [['Mon', 'A', 2], ['Tue', 'B', -1], ['Mon', 'B', 0]] }
    expect(buildChartModel(table, config(table, { kind: 'heatmap', x: 'day', group: 'service', y: ['value'] }))).toEqual({
      kind: 'heatmap', xCategories: ['Mon', 'Tue'], yCategories: ['A', 'B'], cells: [[0, 0, 2], [1, 1, -1], [0, 1, 0]], min: -1, max: 2
    })
    fails(() => buildChartModel({ ...table, rows: [...table.rows, ['Mon', 'A', 3]] }, config(table, { kind: 'heatmap', x: 'day', group: 'service', y: ['value'] })), 'DUPLICATE_CELL')
  })

  it('rejects missing required mappings and multiple measures for single-measure charts', () => {
    for (const kind of ['pie', 'scatter', 'bubble', 'boxplot', 'heatmap'] as const) fails(() => buildChartModel(metrics, config(metrics, { kind })), 'INCOMPATIBLE_MAPPING')
    const single = { ...config(metrics), y: ['latency'] }
    fails(() => buildChartModel(metrics, { ...single, kind: 'heatmap', group: '' }), 'INCOMPATIBLE_MAPPING')
    fails(() => buildChartModel(metrics, { ...single, kind: 'bubble', size: '' }), 'INCOMPATIBLE_MAPPING')
    fails(() => buildChartModel(metrics, { ...single, x: '' }), 'INCOMPATIBLE_MAPPING')
  })

  it('caps plotted values and specialist geometry without sampling', () => {
    const table: ChartTable = { columns: ['x', 'a', 'b', 'c'], rows: Array.from({ length: 5000 }, (_, index) => [`r${index}`, 1, 2, 3]) }
    expect(defaultChartConfig(table).y).toEqual(['a', 'b'])
    fails(() => buildChartModel(table, config(table, { y: ['a', 'b', 'c'] })), 'TOO_MANY_POINTS')
    const labels: ChartTable = { columns: ['x', 'y'], rows: Array.from({ length: 201 }, (_, index) => [`r${index}`, 1]) }
    fails(() => buildChartModel(labels, config(labels, { kind: 'pie' })), 'INPUT_TOO_LARGE')
    fails(() => buildChartModel(labels, config(labels, { kind: 'radar' })), 'INPUT_TOO_LARGE')
    const grouped: ChartTable = { columns: ['x', 'y', 'group'], rows: Array.from({ length: 33 }, (_, index) => [index, 1, `g${index}`]) }
    fails(() => buildChartModel(grouped, config(grouped, { kind: 'scatter', x: 'x', y: ['y'], group: 'group' })), 'INPUT_TOO_LARGE')
  })

  it('rejects arbitrary rendering options and unsupported configuration values', () => {
    const base = config(metrics)
    for (const changes of [{ kind: 'script' }, { bins: 0 }, { bins: 101 }, { bins: 1.5 }, { x: 'absent' }, { y: [] }, { y: ['latency', 'latency'] }, { y: ['absent'] }, { title: 1 }, { title: 'x'.repeat(201) }, { renderer: 'html' }]) {
      fails(() => validateChartConfig(metrics, { ...base, ...changes }), 'INVALID_CONFIG')
    }
    const columns = Array.from({ length: 9 }, (_, index) => `c${index}`)
    const table = { columns, rows: [columns.map(() => 1)] }
    fails(() => validateChartConfig(table, { ...base, x: '', y: columns }), 'INVALID_CONFIG')
  })
})

describe('statistical chart correctness', () => {
  it('counts every histogram sample including the maximum and exact internal boundaries', () => {
    const table: ChartTable = { columns: ['sample'], rows: [[0], [1], [2], [3], [4]] }
    expect(buildChartModel(table, config(table, { kind: 'histogram', bins: 4 }))).toEqual({
      kind: 'histogram', series: [{ name: 'sample', bins: [{ start: 0, end: 1, count: 1 }, { start: 1, end: 2, count: 1 }, { start: 2, end: 3, count: 1 }, { start: 3, end: 4, count: 2 }] }]
    })
  })

  it('uses shared histogram edges for multiple measures and handles a constant sample', () => {
    const table: ChartTable = { columns: ['a', 'b'], rows: [[0, 4], [2, 4]] }
    const model = buildChartModel(table, config(table, { kind: 'histogram', y: ['a', 'b'], bins: 2 }))
    if (model.kind !== 'histogram') throw new Error('Wrong chart')
    expect(model.series[0].bins).toEqual([{ start: 0, end: 2, count: 1 }, { start: 2, end: 4, count: 1 }])
    expect(model.series[1].bins).toEqual([{ start: 0, end: 2, count: 0 }, { start: 2, end: 4, count: 2 }])
    const constant: ChartTable = { columns: ['a'], rows: [[3], [3], [3]] }
    const constantModel = buildChartModel(constant, config(constant, { kind: 'histogram', bins: 10 }))
    if (constantModel.kind !== 'histogram') throw new Error('Wrong chart')
    expect(constantModel.series[0].bins.reduce((total, bin) => total + bin.count, 0)).toBe(3)
    expect(constantModel.series[0].bins.every(bin => bin.end > bin.start)).toBe(true)
  })

  it('refuses unrepresentable histogram bin edges rather than generating zero-width bins', () => {
    const table: ChartTable = { columns: ['a'], rows: [[1e12], [1e12 - 0.0001220703125]] }
    fails(() => buildChartModel(table, config(table, { kind: 'histogram', bins: 100 })), 'INVALID_VALUE')
  })

  it('computes R7 interpolated quartiles and Tukey whiskers while retaining outliers', () => {
    expect(summarizeChartBox([100, 3, 1, 4, 2])).toEqual({ min: 1, q1: 2, median: 3, q3: 4, max: 4, outliers: [100] })
    expect(summarizeChartBox([4, 1, 3, 2])).toEqual({ min: 1, q1: 1.75, median: 2.5, q3: 3.25, max: 4, outliers: [] })
    expect(summarizeChartBox([7])).toEqual({ min: 7, q1: 7, median: 7, q3: 7, max: 7, outliers: [] })
    expect(summarizeChartBox([3, 3, 3, 3, 100])).toEqual({ min: 3, q1: 3, median: 3, q3: 3, max: 3, outliers: [100] })
    fails(() => summarizeChartBox([NaN]), 'INVALID_VALUE')
    fails(() => summarizeChartBox(Array(1)), 'INVALID_VALUE')
    fails(() => summarizeChartBox([]), 'EMPTY_DATA')
  })

  it('computes independent box summaries in stable group order without changing the source', () => {
    const table: ChartTable = { columns: ['group', 'value'], rows: [['B', 1], ['A', 9], ['B', 3], ['A', 7]] }
    const source = JSON.stringify(table)
    expect(buildChartModel(table, config(table, { kind: 'boxplot', group: 'group', y: ['value'] }))).toEqual({
      kind: 'boxplot', categories: ['B', 'A'], boxes: [{ min: 1, q1: 1.5, median: 2, q3: 2.5, max: 3, outliers: [] }, { min: 7, q1: 7.5, median: 8, q3: 8.5, max: 9, outliers: [] }]
    })
    expect(JSON.stringify(table)).toBe(source)
  })
})

describe('chart project compatibility and safety', () => {
  it('uses compact project JSON when indentation would exceed the import limit', () => {
    const columns = ['row', ...Array.from({ length: 23 }, (_, index) => `c${index}`)]
    const table: ChartTable = { columns, rows: Array.from({ length: 5000 }, (_, index) => [`row${index}`, ...Array.from({ length: 23 }, () => 123456)]) }
    const project = { format: 'devfusion.chart' as const, version: 1 as const, table, config: config(table) }
    expect(new TextEncoder().encode(JSON.stringify(project)).byteLength).toBeLessThan(CHART_LIMITS.inputChars)
    expect(new TextEncoder().encode(JSON.stringify(project, null, 2)).byteLength).toBeGreaterThan(CHART_LIMITS.inputChars)
    const imported = parseChartProject(JSON.stringify(project))
    const exported = serializeChartProject(imported)
    expect(exported).not.toContain('\n')
    expect(new TextEncoder().encode(exported).byteLength).toBeLessThanOrEqual(CHART_LIMITS.inputChars)
    expect(parseChartProject(exported)).toEqual(imported)
    expect(serializeChartProject(chartExample('line'))).toContain('\n')
  })

  it('checks the version, format and exact project shape', () => {
    const project = chartExample('line')
    for (const changes of [{ format: 'other' }, { version: 2 }, { script: '<script>' }]) fails(() => validateChartProject({ ...project, ...changes }), 'UNSUPPORTED_PROJECT')
    fails(() => parseChartProject('{'), 'INVALID_JSON')
    fails(() => parseChartProject('[]'), 'UNSUPPORTED_PROJECT')
    fails(() => parseChartProject('x'.repeat(CHART_LIMITS.inputChars + 1)), 'INPUT_TOO_LARGE')
  })

  it('rejects invalid mappings in imported projects before rendering', () => {
    const project = chartExample('pie')
    project.table.rows[0][1] = -1
    fails(() => parseChartProject(JSON.stringify(project)), 'NEGATIVE_VALUE')
  })

  it('returns detached validated arrays and keeps errors free of raw dataset values', () => {
    const project = chartExample('line')
    const validated = validateChartProject(project)
    validated.table.rows[0][1] = 999
    validated.config.y.push('other')
    expect(project.table.rows[0][1]).toBe(120)
    expect(project.config.y).not.toContain('other')
    try { parseChartInput('[{"secret":"password with 201 characters' + 'x'.repeat(201) + '"}]', 'json') } catch (error) {
      expect((error as Error).message).not.toContain('password')
      expect((error as ChartDataError).details).toEqual({ row: 1, column: 1 })
    }
  })
})
