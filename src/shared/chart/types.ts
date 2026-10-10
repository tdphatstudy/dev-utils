export const CHART_KINDS = ['line', 'area', 'bar', 'stacked-bar', 'pie', 'donut', 'scatter', 'bubble', 'histogram', 'boxplot', 'heatmap', 'radar'] as const

export type ChartKind = typeof CHART_KINDS[number]
export type ChartCell = string | number | null
export type ChartTable = { columns: string[]; rows: ChartCell[][] }
export type ChartConfig = {
  kind: ChartKind
  title: string
  x: string
  y: string[]
  group: string
  size: string
  bins: number
  xLabel: string
  yLabel: string
}
export type ChartProject = { format: 'devfusion.chart'; version: 1; table: ChartTable; config: ChartConfig }
export type ChartPoint = { x: number; y: number; size: number }
export type HistogramBin = { start: number; end: number; count: number }
export type BoxSummary = { min: number; q1: number; median: number; q3: number; max: number; outliers: number[] }
export type ChartModel =
  | { kind: 'line' | 'area' | 'bar' | 'stacked-bar' | 'radar'; categories: string[]; series: { name: string; values: (number | null)[] }[] }
  | { kind: 'pie' | 'donut'; data: { name: string; value: number }[] }
  | { kind: 'scatter' | 'bubble'; series: { name: string; points: ChartPoint[] }[] }
  | { kind: 'histogram'; series: { name: string; bins: HistogramBin[] }[] }
  | { kind: 'boxplot'; categories: string[]; boxes: BoxSummary[] }
  | { kind: 'heatmap'; xCategories: string[]; yCategories: string[]; cells: [number, number, number][]; min: number; max: number }

export const CHART_LIMITS = {
  inputChars: 1024 * 1024,
  rows: 5000,
  columns: 24,
  cellChars: 200,
  columnChars: 80,
  magnitude: 1e12,
  selectedSeries: 8,
  plottedValues: 12000,
  groups: 32,
  slices: 200,
  radarCategories: 32
} as const
