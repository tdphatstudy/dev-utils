import { buildChartModel } from './model'
import { validateChartTable } from './table'
import { CHART_LIMITS, type ChartConfig, type ChartKind, type ChartProject, type ChartTable } from './types'

export function defaultChartConfig(table: ChartTable, kind: ChartKind = 'line'): ChartConfig {
  const valid = validateChartTable(table)
  const numeric = valid.columns.filter((_, index) => valid.rows.every(row => row[index] === null || typeof row[index] === 'number') && valid.rows.some(row => typeof row[index] === 'number'))
  const labels = valid.columns.filter(column => !numeric.includes(column))
  const x = labels[0] ?? valid.columns[0]
  const selected = numeric.filter(column => column !== x)
  const count = Math.max(1, Math.min(CHART_LIMITS.selectedSeries, Math.floor(CHART_LIMITS.plottedValues / valid.rows.length)))
  const config: ChartConfig = {
    kind, title: '', x, y: (selected.length ? selected : numeric.length ? numeric : [valid.columns[0]]).slice(0, count),
    group: '', size: '', bins: 10, xLabel: '', yLabel: ''
  }
  if (kind === 'pie' || kind === 'donut' || kind === 'heatmap' || kind === 'boxplot') config.y = [numeric[0] ?? valid.columns[0]]
  if (kind === 'scatter' || kind === 'bubble') {
    config.x = numeric[0] ?? valid.columns[0]
    config.y = [numeric[1] ?? numeric[0] ?? valid.columns[0]]
    config.group = labels[0] ?? ''
    config.size = kind === 'bubble' ? numeric[2] ?? numeric[1] ?? numeric[0] ?? valid.columns[0] : ''
  }
  if (kind === 'boxplot') config.group = labels[0] ?? ''
  if (kind === 'heatmap') {
    config.x = labels[0] ?? valid.columns[0]
    config.group = labels[1] ?? valid.columns.find(column => column !== config.x && column !== config.y[0]) ?? ''
  }
  return config
}

export function chartExample(kind: ChartKind): ChartProject {
  let table: ChartTable
  if (kind === 'scatter' || kind === 'bubble') {
    table = {
      columns: ['duration_ms', 'memory_mb', 'requests', 'service'],
      rows: [[12, 110, 60, 'API'], [18, 160, 90, 'API'], [24, 180, 125, 'API'], [15, 80, 45, 'Worker'], [26, 140, 80, 'Worker'], [34, 220, 145, 'Worker']]
    }
  } else if (kind === 'histogram') {
    table = { columns: ['latency_ms'], rows: [12, 14, 18, 18, 20, 21, 21, 22, 25, 28, 35, 42, 55, 80].map(value => [value]) }
  } else if (kind === 'boxplot') {
    table = {
      columns: ['service', 'latency_ms'],
      rows: [...[10, 12, 15, 17, 20, 22, 80].map(value => ['API', value]), ...[8, 10, 11, 12, 14, 16, 18].map(value => ['Worker', value])]
    }
  } else if (kind === 'heatmap') {
    table = {
      columns: ['day', 'service', 'errors'],
      rows: [['Mon', 'API', 2], ['Tue', 'API', 4], ['Wed', 'API', 1], ['Mon', 'Worker', 0], ['Tue', 'Worker', 3], ['Wed', 'Worker', 2]]
    }
  } else if (kind === 'pie' || kind === 'donut') {
    table = { columns: ['language', 'files'], rows: [['TypeScript', 120], ['Python', 70], ['Go', 45], ['Rust', 30]] }
  } else if (kind === 'radar') {
    table = { columns: ['metric', 'current', 'target'], rows: [['Tests', 72, 90], ['Performance', 85, 90], ['Reliability', 80, 95], ['Accessibility', 76, 90], ['Documentation', 68, 85]] }
  } else {
    table = { columns: ['release', 'api_ms', 'worker_ms'], rows: [['v1.0', 120, 90], ['v1.1', 105, 85], ['v1.2', 92, 76], ['v1.3', 80, 70], ['v1.4', 74, 66]] }
  }
  const config = defaultChartConfig(table, kind)
  if (kind === 'histogram') config.bins = 7
  buildChartModel(table, config)
  return { format: 'devfusion.chart', version: 1, table, config }
}
