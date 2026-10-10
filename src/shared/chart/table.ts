import { ChartDataError } from './errors'
import { CHART_LIMITS, type ChartCell, type ChartTable } from './types'

const UNSAFE_KEYS = new Set(['__proto__', 'prototype', 'constructor'])
const NUMBER_LITERAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/
const UNSUPPORTED_TEXT = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\uD800-\uDFFF]/u

export function isChartString(value: unknown, maxChars: number = CHART_LIMITS.cellChars): value is string {
  return typeof value === 'string' && value.length <= maxChars && !UNSUPPORTED_TEXT.test(value)
}

export function isChartRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
}

export function assertChartText(text: unknown): asserts text is string {
  if (typeof text !== 'string') throw new ChartDataError('INVALID_VALUE')
  if (text.length > CHART_LIMITS.inputChars || new TextEncoder().encode(text).byteLength > CHART_LIMITS.inputChars) {
    throw new ChartDataError('INPUT_TOO_LARGE', { limit: CHART_LIMITS.inputChars })
  }
}

function validateColumns(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0) throw new ChartDataError('INVALID_TABLE')
  if (value.length > CHART_LIMITS.columns) throw new ChartDataError('INPUT_TOO_LARGE', { limit: CHART_LIMITS.columns })
  const columns: string[] = []
  for (const column of value) {
    if (!isChartString(column, CHART_LIMITS.columnChars) || !column.trim() || UNSAFE_KEYS.has(column)) {
      throw new ChartDataError('INVALID_TABLE')
    }
    if (columns.includes(column)) throw new ChartDataError('INVALID_TABLE')
    columns.push(column)
  }
  return columns
}

function validateCell(cell: unknown, row: number, column: number): ChartCell {
  if (cell === null) return null
  if (typeof cell === 'number' && Number.isFinite(cell) && Math.abs(cell) <= CHART_LIMITS.magnitude) return cell
  if (isChartString(cell)) return cell
  throw new ChartDataError('INVALID_VALUE', { row: row + 1, column: column + 1 })
}

export function validateChartTable(value: unknown): ChartTable {
  if (!isChartRecord(value) || Object.keys(value).some(key => key !== 'columns' && key !== 'rows')) throw new ChartDataError('INVALID_TABLE')
  const columns = validateColumns(value.columns)
  if (!Array.isArray(value.rows)) throw new ChartDataError('INVALID_TABLE')
  if (value.rows.length === 0) throw new ChartDataError('EMPTY_DATA')
  if (value.rows.length > CHART_LIMITS.rows) throw new ChartDataError('INPUT_TOO_LARGE', { limit: CHART_LIMITS.rows })
  const rows = Array.from(value.rows, (row: unknown, rowIndex: number) => {
    if (!Array.isArray(row) || row.length !== columns.length) throw new ChartDataError('INVALID_TABLE', { row: rowIndex + 1 })
    return Array.from(row, (cell, columnIndex) => validateCell(cell, rowIndex, columnIndex))
  })
  return { columns, rows }
}

function parseJson(text: string): ChartTable {
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new ChartDataError('INVALID_JSON') }
  if (!Array.isArray(value)) throw new ChartDataError('INVALID_TABLE')
  if (value.length === 0) throw new ChartDataError('EMPTY_DATA')
  if (value.length > CHART_LIMITS.rows) throw new ChartDataError('INPUT_TOO_LARGE', { limit: CHART_LIMITS.rows })
  if (!isChartRecord(value[0])) throw new ChartDataError('INVALID_TABLE')
  const columns = validateColumns(Object.keys(value[0]))
  const rows = value.map((record: unknown, rowIndex: number) => {
    if (!isChartRecord(record) || Object.keys(record).length !== columns.length || columns.some(column => !Object.hasOwn(record, column))) {
      throw new ChartDataError('INVALID_TABLE', { row: rowIndex + 1 })
    }
    return columns.map((column, columnIndex) => validateCell(record[column], rowIndex, columnIndex))
  })
  return { columns, rows }
}

type CsvField = { value: string; quoted: boolean }

function parseCsv(text: string): ChartTable {
  const records: CsvField[][] = []
  let row: CsvField[] = []
  let field = ''
  let quoted = false
  let inQuote = false
  let closedQuote = false
  const pushField = (): void => {
    row.push({ value: field, quoted })
    if (row.length > CHART_LIMITS.columns) throw new ChartDataError('INPUT_TOO_LARGE', { limit: CHART_LIMITS.columns })
    field = ''
    quoted = false
    closedQuote = false
  }
  const pushRow = (): void => {
    pushField()
    records.push(row)
    if (records.length > CHART_LIMITS.rows + 1) throw new ChartDataError('INPUT_TOO_LARGE', { limit: CHART_LIMITS.rows })
    row = []
  }
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (inQuote) {
      if (char === '"') {
        if (text[index + 1] === '"') { field += '"'; index++ }
        else { inQuote = false; closedQuote = true }
      } else field += char
    } else if (char === ',') pushField()
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++
      pushRow()
    } else if (char === '"') {
      if (field || closedQuote) throw new ChartDataError('INVALID_CSV')
      quoted = true
      inQuote = true
    } else {
      if (closedQuote) throw new ChartDataError('INVALID_CSV')
      field += char
    }
    if (field.length > CHART_LIMITS.cellChars) throw new ChartDataError('INPUT_TOO_LARGE', { limit: CHART_LIMITS.cellChars })
  }
  if (inQuote) throw new ChartDataError('INVALID_CSV')
  if (field || quoted || row.length || (text && !/[\r\n]$/.test(text))) pushRow()
  if (records.length === 0) throw new ChartDataError('EMPTY_DATA')
  const columns = validateColumns(records[0].map(cell => cell.value))
  if (records.length === 1) throw new ChartDataError('EMPTY_DATA')
  const rows = records.slice(1).map((record, rowIndex) => {
    if (record.length !== columns.length) throw new ChartDataError('INVALID_TABLE', { row: rowIndex + 1 })
    return record.map((cell, columnIndex): ChartCell => {
      const value = cell.quoted ? cell.value : cell.value === '' ? null : NUMBER_LITERAL.test(cell.value) ? Number(cell.value) : cell.value
      return validateCell(value, rowIndex, columnIndex)
    })
  })
  return { columns, rows }
}

export function parseChartInput(text: string, format: 'json' | 'csv'): ChartTable {
  assertChartText(text)
  const normalized = text.startsWith('\uFEFF') ? text.slice(1) : text
  if (!normalized.trim()) throw new ChartDataError('EMPTY_DATA')
  if (format === 'json') return parseJson(normalized)
  if (format === 'csv') return parseCsv(normalized)
  throw new ChartDataError('INVALID_CONFIG')
}

export function chartTableToJson(table: ChartTable): string {
  const valid = validateChartTable(table)
  const result = JSON.stringify(valid.rows.map(row => Object.fromEntries(valid.columns.map((column, index) => [column, row[index]]))), null, 2)
  assertChartText(result)
  return result
}

export function toChartCsv(table: ChartTable, options: { neutralizeFormulas?: boolean } = {}): string {
  const valid = validateChartTable(table)
  const encode = (cell: ChartCell, maxChars: number): string => {
    if (cell === null) return ''
    if (typeof cell === 'number') return Object.is(cell, -0) ? '-0' : String(cell)
    const value = options.neutralizeFormulas && /^\s*[=+\-@]/u.test(cell) ? `'${cell}` : cell
    if (value.length > maxChars) throw new ChartDataError('INPUT_TOO_LARGE', { limit: maxChars })
    return `"${value.replace(/"/g, '""')}"`
  }
  const result = [valid.columns.map(cell => encode(cell, CHART_LIMITS.columnChars)).join(','), ...valid.rows.map(row => row.map(cell => encode(cell, CHART_LIMITS.cellChars)).join(','))].join('\r\n')
  assertChartText(result)
  return result
}
