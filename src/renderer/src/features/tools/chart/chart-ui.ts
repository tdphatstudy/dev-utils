import type { ChartKind } from '@shared/chart/types'
import type { DiagramKind } from '@shared/chart-diagrams'
import { messageKey } from '@shared/i18n/message-key'
import { chartTableToJson } from '@shared/chart/table'

export const CHART_LABELS: Record<ChartKind, string> = {
  line: messageKey('Line chart'), area: messageKey('Area chart'), bar: messageKey('Bar chart'),
  'stacked-bar': messageKey('Stacked bar'), pie: messageKey('Pie chart'), donut: messageKey('Donut chart'),
  scatter: messageKey('Scatter plot'), bubble: messageKey('Bubble chart'), histogram: messageKey('Histogram'),
  boxplot: messageKey('Box plot'), heatmap: messageKey('Heatmap'), radar: messageKey('Radar chart')
}

export const DIAGRAM_LABELS: Record<DiagramKind, string> = {
  flowchart: messageKey('Flowchart'), sequence: messageKey('Sequence diagram'), class: messageKey('Class diagram'),
  er: messageKey('ER diagram'), state: messageKey('State diagram'), gantt: messageKey('Gantt chart')
}

export const chartError = (error: unknown, fallback: string): string => {
  if (error instanceof Error && (error.name === 'ChartDataError' || error.name === 'ChartDiagramError')) return error.message
  return fallback
}

export function tableJson(table: import('@shared/chart/types').ChartTable): string {
  return chartTableToJson(table)
}
