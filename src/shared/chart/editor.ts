import { ChartDataError } from './errors'
import { buildChartModel } from './model'
import { defaultChartConfig } from './examples'
import { isChartString, validateChartTable } from './table'
import { CHART_LIMITS, type ChartCell, type ChartConfig, type ChartKind, type ChartTable } from './types'

export type ChartCellType = 'text' | 'number' | 'null'
const NUMBER_LITERAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/
const SINGLE_VALUE = new Set<ChartKind>(['pie', 'donut', 'scatter', 'bubble', 'heatmap', 'boxplot'])

/** Explicit types avoid turning text such as 001, null or =SUM(A1) into another value. */
export function editChartCell(text: string, type: ChartCellType): ChartCell {
  if (type === 'null') return null
  if (type === 'text') {
    if (!isChartString(text)) throw new ChartDataError('INVALID_VALUE')
    return text
  }
  if (type !== 'number' || !NUMBER_LITERAL.test(text)) throw new ChartDataError('INVALID_VALUE')
  const value = Number(text)
  if (!Number.isFinite(value) || Math.abs(value) > CHART_LIMITS.magnitude) throw new ChartDataError('INVALID_VALUE')
  return value
}

export function chartCellText(value: ChartCell): string {
  return value === null ? '' : Object.is(value, -0) ? '-0' : String(value)
}

export function reconcileChartMapping(table: ChartTable, config: ChartConfig, rename?: { from: string; to: string }): ChartConfig {
  const defaults = defaultChartConfig(table, config.kind)
  const named = (column: string): string => rename && column === rename.from ? rename.to : column
  const existing = (column: string): boolean => table.columns.includes(column)
  const values = config.y.map(named).filter(existing)
  return {
    ...config,
    x: existing(named(config.x)) ? named(config.x) : defaults.x,
    y: values.length ? values : defaults.y,
    group: existing(named(config.group)) ? named(config.group) : defaults.group,
    size: existing(named(config.size)) ? named(config.size) : defaults.size
  }
}

export function changeChartKind(table: ChartTable, current: ChartConfig, kind: ChartKind, remembered?: ChartConfig): ChartConfig {
  const defaults = defaultChartConfig(table, kind)
  const candidate = reconcileChartMapping(table, { ...(remembered ?? current), kind, title: current.title, xLabel: current.xLabel, yLabel: current.yLabel })
  if (SINGLE_VALUE.has(kind)) candidate.y = candidate.y.slice(0, 1)
  try { buildChartModel(table, candidate); return candidate } catch { /* Adapt only when the old mapping cannot draw this kind. */ }
  const numeric = new Set(table.columns.filter((_, index) => table.rows.every(row => row[index] === null || typeof row[index] === 'number') && table.rows.some(row => typeof row[index] === 'number')))
  const adapted = { ...candidate, y: candidate.y.filter(column => numeric.has(column)) }
  if (!adapted.y.length) adapted.y = defaults.y
  if (kind === 'scatter' || kind === 'bubble') {
    if (!numeric.has(adapted.x)) adapted.x = defaults.x
    if (kind === 'bubble' && !numeric.has(adapted.size)) adapted.size = defaults.size
  }
  if (kind === 'heatmap' && !adapted.group) adapted.group = defaults.group
  try { buildChartModel(table, adapted); return adapted } catch { /* Incompatible shapes and chart limits need a fresh mapping. */ }
  const fallback = { ...defaults, title: current.title, xLabel: current.xLabel, yLabel: current.yLabel, bins: candidate.bins }
  return fallback
}

export function renameChartColumn(table: ChartTable, index: number, name: string): ChartTable {
  if (!Number.isInteger(index) || index < 0 || index >= table.columns.length) throw new ChartDataError('INVALID_TABLE')
  const columns = table.columns.map((column, columnIndex) => columnIndex === index ? name : column)
  return validateChartTable({ columns, rows: table.rows })
}

export function newChartTable(kind: ChartKind = 'line'): ChartTable {
  if (kind === 'scatter' || kind === 'bubble') return { columns: ['X', 'Value', 'Size'], rows: [[1, 10, 5], [2, 20, 10], [3, 15, 8]] }
  if (kind === 'histogram') return { columns: ['Value'], rows: [[10], [20], [15]] }
  if (kind === 'boxplot') return { columns: ['Group', 'Value'], rows: [['Group 1', 10], ['Group 1', 20], ['Group 1', 15]] }
  if (kind === 'heatmap') return { columns: ['Category', 'Group', 'Value'], rows: [['Item 1', 'Group 1', 10], ['Item 2', 'Group 1', 20], ['Item 3', 'Group 1', 15]] }
  return { columns: ['Category', 'Value'], rows: [['Item 1', 10], ['Item 2', 20], ['Item 3', 15]] }
}
