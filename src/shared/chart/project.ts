import { ChartDataError } from './errors'
import { buildChartModel, validateChartConfig } from './model'
import { assertChartText, isChartRecord, validateChartTable } from './table'
import type { ChartProject } from './types'

export function validateChartProject(value: unknown): ChartProject {
  if (!isChartRecord(value) || value.format !== 'devfusion.chart' || value.version !== 1 ||
      Object.keys(value).length !== 4 || Object.keys(value).some(key => !['format', 'version', 'table', 'config'].includes(key))) {
    throw new ChartDataError('UNSUPPORTED_PROJECT')
  }
  const table = validateChartTable(value.table)
  const config = validateChartConfig(table, value.config)
  buildChartModel(table, config)
  return { format: 'devfusion.chart', version: 1, table, config }
}

export function parseChartProject(text: string): ChartProject {
  assertChartText(text)
  let value: unknown
  try { value = JSON.parse(text.startsWith('\uFEFF') ? text.slice(1) : text) } catch { throw new ChartDataError('INVALID_JSON') }
  return validateChartProject(value)
}

export function serializeChartProject(project: ChartProject): string {
  const valid = validateChartProject(project)
  const pretty = JSON.stringify(valid, null, 2)
  try {
    assertChartText(pretty)
    return pretty
  } catch (error) {
    if (!(error instanceof ChartDataError) || error.code !== 'INPUT_TOO_LARGE') throw error
  }
  const compact = JSON.stringify(valid)
  assertChartText(compact)
  return compact
}
