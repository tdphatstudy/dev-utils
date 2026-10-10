import { ChartDataError } from './errors'
import { isChartRecord, isChartString, validateChartTable } from './table'
import { CHART_KINDS, CHART_LIMITS, type BoxSummary, type ChartCell, type ChartConfig, type ChartModel, type ChartTable, type HistogramBin } from './types'

const CONFIG_KEYS = new Set(['kind', 'title', 'x', 'y', 'group', 'size', 'bins', 'xLabel', 'yLabel'])

export function validateChartConfig(table: ChartTable, value: unknown): ChartConfig {
  const valid = validateChartTable(table)
  if (!isChartRecord(value) || Object.keys(value).length !== CONFIG_KEYS.size || Object.keys(value).some(key => !CONFIG_KEYS.has(key))) {
    throw new ChartDataError('INVALID_CONFIG')
  }
  if (typeof value.kind !== 'string' || !CHART_KINDS.includes(value.kind as ChartConfig['kind'])) throw new ChartDataError('INVALID_CONFIG')
  for (const field of ['title', 'xLabel', 'yLabel'] as const) {
    if (!isChartString(value[field])) throw new ChartDataError('INVALID_CONFIG')
  }
  for (const field of ['x', 'group', 'size'] as const) {
    if (typeof value[field] !== 'string' || (value[field] !== '' && !valid.columns.includes(value[field]))) throw new ChartDataError('INVALID_CONFIG')
  }
  if (!Array.isArray(value.y) || value.y.length === 0 || value.y.length > CHART_LIMITS.selectedSeries ||
      Array.from(value.y).some(column => typeof column !== 'string' || !valid.columns.includes(column)) || new Set(value.y).size !== value.y.length) {
    throw new ChartDataError('INVALID_CONFIG')
  }
  if (!Number.isInteger(value.bins) || (value.bins as number) < 1 || (value.bins as number) > 100) throw new ChartDataError('INVALID_CONFIG')
  return {
    kind: value.kind as ChartConfig['kind'], title: value.title as string, x: value.x as string,
    y: [...value.y] as string[], group: value.group as string, size: value.size as string,
    bins: value.bins as number, xLabel: value.xLabel as string, yLabel: value.yLabel as string
  }
}

function numberAt(table: ChartTable, row: number, column: number, nullable = false): number | null {
  const value = table.rows[row][column]
  if (nullable && value === null) return null
  if (typeof value !== 'number') throw new ChartDataError('INCOMPATIBLE_MAPPING', { row: row + 1, column: column + 1 })
  return value
}

function labelAt(value: ChartCell, row: number, column: number): string {
  if (value === null || value === '') throw new ChartDataError('INCOMPATIBLE_MAPPING', { row: row + 1, column: column + 1 })
  return String(value)
}

function requireColumn(table: ChartTable, column: string): number {
  const index = table.columns.indexOf(column)
  if (index < 0) throw new ChartDataError('INCOMPATIBLE_MAPPING')
  return index
}

function requireSingle(config: ChartConfig): void {
  if (config.y.length !== 1) throw new ChartDataError('INCOMPATIBLE_MAPPING')
}

function limit(value: number, maximum: number): void {
  if (value > maximum) throw new ChartDataError('INPUT_TOO_LARGE', { limit: maximum })
}

function nonnegative(value: number): number {
  if (value < 0) throw new ChartDataError('NEGATIVE_VALUE')
  return value
}

function quantile(sorted: number[], fraction: number): number {
  const index = (sorted.length - 1) * fraction
  const lower = Math.floor(index)
  const weight = index - lower
  return sorted[lower] + weight * (sorted[Math.min(lower + 1, sorted.length - 1)] - sorted[lower])
}

export function summarizeChartBox(values: number[]): BoxSummary {
  if (!Array.isArray(values) || values.length === 0) throw new ChartDataError('EMPTY_DATA')
  limit(values.length, CHART_LIMITS.rows)
  if (Array.from(values).some(value => typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > CHART_LIMITS.magnitude)) throw new ChartDataError('INVALID_VALUE')
  const sorted = [...values].sort((left, right) => left - right)
  const q1 = quantile(sorted, 0.25)
  const median = quantile(sorted, 0.5)
  const q3 = quantile(sorted, 0.75)
  const spread = (q3 - q1) * 1.5
  const inner = sorted.filter(value => value >= q1 - spread && value <= q3 + spread)
  return { min: inner[0], q1, median, q3, max: inner[inner.length - 1], outliers: sorted.filter(value => value < q1 - spread || value > q3 + spread) }
}

function categorical(table: ChartTable, config: ChartConfig): ChartModel {
  const x = requireColumn(table, config.x)
  const categories = table.rows.map((row, index) => labelAt(row[x], index, x))
  if (new Set(categories).size !== categories.length) throw new ChartDataError('DUPLICATE_CATEGORY')
  if (config.kind === 'radar') {
    if (categories.length < 3) throw new ChartDataError('INCOMPATIBLE_MAPPING')
    limit(categories.length, CHART_LIMITS.radarCategories)
  }
  const nullable = config.kind === 'line' || config.kind === 'area'
  const series = config.y.map(name => {
    const column = requireColumn(table, name)
    const values = table.rows.map((_, row) => {
      const value = numberAt(table, row, column, nullable)
      return config.kind === 'radar' ? nonnegative(value as number) : value
    })
    if (values.every(value => value === null)) throw new ChartDataError('INCOMPATIBLE_MAPPING')
    return { name, values }
  })
  return { kind: config.kind as 'line' | 'area' | 'bar' | 'stacked-bar' | 'radar', categories, series }
}

function histogram(table: ChartTable, config: ChartConfig): ChartModel {
  const samples = config.y.map(name => ({ name, values: table.rows.map((_, row) => numberAt(table, row, requireColumn(table, name)) as number) }))
  let minimum = Infinity
  let maximum = -Infinity
  for (const sample of samples) for (const value of sample.values) { minimum = Math.min(minimum, value); maximum = Math.max(maximum, value) }
  if (minimum === maximum) {
    const padding = Math.max(0.5, Math.abs(minimum) * 0.01)
    minimum -= padding
    maximum += padding
  }
  const width = (maximum - minimum) / config.bins
  const edges = Array.from({ length: config.bins + 1 }, (_, index) => index === config.bins ? maximum : minimum + index * width)
  if (edges.some((edge, index) => !Number.isFinite(edge) || (index > 0 && edge <= edges[index - 1]))) throw new ChartDataError('INVALID_VALUE')
  return {
    kind: 'histogram',
    series: samples.map(sample => {
      const bins: HistogramBin[] = edges.slice(0, -1).map((start, index) => ({ start, end: edges[index + 1], count: 0 }))
      for (const value of sample.values) {
        let lower = 0
        let upper = config.bins - 1
        while (lower < upper) {
          const middle = Math.floor((lower + upper + 1) / 2)
          if (value >= edges[middle]) lower = middle
          else upper = middle - 1
        }
        bins[lower].count++
      }
      return { name: sample.name, bins }
    })
  }
}

export function buildChartModel(table: ChartTable, value: ChartConfig): ChartModel {
  const valid = validateChartTable(table)
  const config = validateChartConfig(valid, value)
  if (valid.rows.length * config.y.length > CHART_LIMITS.plottedValues) throw new ChartDataError('TOO_MANY_POINTS', { limit: CHART_LIMITS.plottedValues })
  if (['line', 'area', 'bar', 'stacked-bar', 'radar'].includes(config.kind)) return categorical(valid, config)
  if (config.kind === 'histogram') return histogram(valid, config)
  requireSingle(config)
  const y = requireColumn(valid, config.y[0])
  if (config.kind === 'pie' || config.kind === 'donut') {
    limit(valid.rows.length, CHART_LIMITS.slices)
    const x = requireColumn(valid, config.x)
    const data = valid.rows.map((row, index) => ({ name: labelAt(row[x], index, x), value: nonnegative(numberAt(valid, index, y) as number) }))
    if (new Set(data.map(entry => entry.name)).size !== data.length) throw new ChartDataError('DUPLICATE_CATEGORY')
    if (data.every(entry => entry.value === 0)) throw new ChartDataError('INCOMPATIBLE_MAPPING')
    return { kind: config.kind, data }
  }
  const group = config.group ? requireColumn(valid, config.group) : -1
  if (config.kind === 'heatmap') {
    const x = requireColumn(valid, config.x)
    if (group < 0) throw new ChartDataError('INCOMPATIBLE_MAPPING')
    const xCategories: string[] = []
    const yCategories: string[] = []
    const xIndices = new Map<string, number>()
    const yIndices = new Map<string, number>()
    const seen = new Set<string>()
    const cells: [number, number, number][] = []
    let minimum = Infinity
    let maximum = -Infinity
    valid.rows.forEach((row, index) => {
      const xName = labelAt(row[x], index, x)
      const yName = labelAt(row[group], index, group)
      if (!xIndices.has(xName)) { xIndices.set(xName, xCategories.length); xCategories.push(xName) }
      if (!yIndices.has(yName)) { yIndices.set(yName, yCategories.length); yCategories.push(yName) }
      const xIndex = xIndices.get(xName)!
      const yIndex = yIndices.get(yName)!
      const coordinate = `${xIndex}:${yIndex}`
      if (seen.has(coordinate)) throw new ChartDataError('DUPLICATE_CELL', { row: index + 1 })
      seen.add(coordinate)
      const measure = numberAt(valid, index, y) as number
      minimum = Math.min(minimum, measure)
      maximum = Math.max(maximum, measure)
      cells.push([xIndex, yIndex, measure])
    })
    return { kind: 'heatmap', xCategories, yCategories, cells, min: minimum, max: maximum }
  }
  const groups = new Map<string, number[]>()
  valid.rows.forEach((row, index) => {
    const name = group >= 0 ? labelAt(row[group], index, group) : config.y[0]
    if (!groups.has(name)) { groups.set(name, []); limit(groups.size, CHART_LIMITS.groups) }
    groups.get(name)!.push(index)
  })
  if (config.kind === 'boxplot') {
    return { kind: 'boxplot', categories: [...groups.keys()], boxes: [...groups.values()].map(rows => summarizeChartBox(rows.map(row => numberAt(valid, row, y) as number))) }
  }
  if (config.kind !== 'scatter' && config.kind !== 'bubble') throw new ChartDataError('INVALID_CONFIG')
  const x = requireColumn(valid, config.x)
  const size = config.kind === 'bubble' ? requireColumn(valid, config.size) : -1
  return {
    kind: config.kind,
    series: [...groups].map(([name, rows]) => ({
      name,
      points: rows.map(row => ({ x: numberAt(valid, row, x) as number, y: numberAt(valid, row, y) as number, size: size >= 0 ? nonnegative(numberAt(valid, row, size) as number) : 1 }))
    }))
  }
}
