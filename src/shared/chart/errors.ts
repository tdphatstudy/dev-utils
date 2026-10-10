export const CHART_ERROR_MESSAGES = {
  INPUT_TOO_LARGE: 'Chart data exceeds the supported limits.',
  EMPTY_DATA: 'Add at least one data row.',
  INVALID_JSON: 'Enter valid JSON data.',
  INVALID_CSV: 'Enter valid CSV data with a header row.',
  INVALID_TABLE: 'Use a rectangular table with unique column names.',
  INVALID_VALUE: 'Chart values must be finite numbers or short text.',
  INVALID_CONFIG: 'Choose valid chart settings.',
  INCOMPATIBLE_MAPPING: 'The selected columns do not match this chart type.',
  TOO_MANY_POINTS: 'Reduce the number of plotted values.',
  NEGATIVE_VALUE: 'This chart requires nonnegative values.',
  DUPLICATE_CATEGORY: 'Category names must be unique for this chart.',
  DUPLICATE_CELL: 'Each heatmap coordinate must appear only once.',
  UNSUPPORTED_PROJECT: 'This chart project format is not supported.'
} as const

export type ChartErrorCode = keyof typeof CHART_ERROR_MESSAGES
export type ChartErrorDetails = { row?: number; column?: number; limit?: number }

export class ChartDataError extends Error {
  readonly code: ChartErrorCode
  readonly details: ChartErrorDetails

  constructor(code: ChartErrorCode, details: ChartErrorDetails = {}) {
    super(CHART_ERROR_MESSAGES[code])
    this.name = 'ChartDataError'
    this.code = code
    this.details = details
  }
}
