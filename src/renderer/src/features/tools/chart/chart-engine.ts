import { init, use, type EChartsType } from 'echarts/core'
import { BarChart, LineChart, PieChart, ScatterChart, BoxplotChart, HeatmapChart, RadarChart } from 'echarts/charts'
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent, TitleComponent, DataZoomComponent, VisualMapComponent, RadarComponent } from 'echarts/components'
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers'
import type { EChartsOption } from 'echarts'
import type { ChartConfig, ChartModel } from '@shared/chart/types'
import { t as uiText } from '@renderer/i18n'
import { CHART_LABELS } from './chart-ui'

use([BarChart, LineChart, PieChart, ScatterChart, BoxplotChart, HeatmapChart, RadarChart, AriaComponent, GridComponent, LegendComponent, TooltipComponent, TitleComponent, DataZoomComponent, VisualMapComponent, RadarComponent, CanvasRenderer, SVGRenderer])

const colors = ['#307bd9', '#12a17b', '#e08a22', '#9b65cc', '#d95378', '#138d9c', '#a98232', '#697fc2']
const tick = (value: number): string => value.toString()

export type ChartViewState = { legend: Record<string, boolean>; zoom: { start: number; end: number }[] }

/** Copy only known interaction fields; runtime options and callbacks never enter exports. */
export function captureChartView(options: unknown): ChartViewState {
  const result: ChartViewState = { legend: Object.create(null) as Record<string, boolean>, zoom: [] }
  if (!options || typeof options !== 'object') return result
  const value = options as { legend?: unknown; dataZoom?: unknown }
  const legends = Array.isArray(value.legend) ? value.legend : value.legend ? [value.legend] : []
  for (const legend of legends) {
    if (!legend || typeof legend !== 'object') continue
    const selected = (legend as { selected?: unknown }).selected
    if (!selected || typeof selected !== 'object') continue
    for (const [name, enabled] of Object.entries(selected)) if (typeof enabled === 'boolean' && name.length <= 200) result.legend[name] = enabled
  }
  if (Array.isArray(value.dataZoom)) for (const zoom of value.dataZoom.slice(0, 8)) {
    if (!zoom || typeof zoom !== 'object') continue
    const range = zoom as { start?: unknown; end?: unknown }
    if (typeof range.start === 'number' && typeof range.end === 'number' && Number.isFinite(range.start) && Number.isFinite(range.end) && range.start >= 0 && range.start <= range.end && range.end <= 100) {
      result.zoom.push({ start: range.start, end: range.end })
    }
  }
  return result
}

export function applyChartView(options: EChartsOption, state?: ChartViewState): EChartsOption {
  if (!state) return options
  const safe = captureChartView({ legend: { selected: state.legend }, dataZoom: state.zoom })
  // ECharts clones options through hasOwnProperty; give it an ordinary dictionary without object-method keys.
  const selected = Object.fromEntries(Object.entries(safe.legend).filter(([name]) => !['__proto__', 'prototype', 'constructor', 'hasOwnProperty'].includes(name)))
  if (options.legend && !Array.isArray(options.legend)) options.legend = { ...options.legend, selected }
  if (Array.isArray(options.dataZoom)) options.dataZoom = options.dataZoom.map((zoom, index) => ({ ...zoom, ...(safe.zoom[index] ?? {}) }))
  return options
}

export function chartOptions(model: ChartModel, config: ChartConfig, dark: boolean, background = 'transparent'): EChartsOption {
  const ink = dark ? '#e4e9f1' : '#253044'
  const muted = dark ? '#b3bdcc' : '#526177'
  const grid = dark ? '#454f60' : '#e3e8ef'
  const option: EChartsOption = {
    animation: false,
    color: colors,
    backgroundColor: background,
    textStyle: { color: ink, fontFamily: 'Segoe UI, sans-serif' },
    title: { text: config.title, left: 'center', top: 8, textStyle: { color: ink, fontSize: 16, fontWeight: 600, overflow: 'truncate', width: 280 } },
    tooltip: { renderMode: 'richText', confine: true, trigger: 'item', textStyle: { color: ink }, backgroundColor: dark ? '#252c38' : '#ffffff', borderColor: grid },
    legend: { type: 'scroll', top: config.title ? 38 : 10, textStyle: { color: muted }, pageIconColor: muted },
    aria: { enabled: true, label: { description: [uiText('Chart preview'), uiText(CHART_LABELS[config.kind]), config.title].filter(Boolean).join(' · ') }, decal: { show: false } }
  }
  const axes = (categories?: string[]): void => {
    option.grid = { left: 58, right: 28, top: config.title ? 86 : 60, bottom: 66, containLabel: true }
    option.xAxis = { type: categories ? 'category' : 'value', data: categories, name: config.xLabel, nameLocation: 'middle', nameGap: 42, axisLabel: { color: muted, hideOverlap: true, overflow: 'truncate', width: 90 }, axisLine: { lineStyle: { color: muted } }, splitLine: { show: !categories, lineStyle: { color: grid } } }
    option.yAxis = { type: 'value', name: config.yLabel, axisLabel: { color: muted }, axisLine: { show: false }, splitLine: { lineStyle: { color: grid } } }
    if (categories && categories.length > 40) {
      option.dataZoom = [{ type: 'inside', xAxisIndex: 0, filterMode: 'none' }, { type: 'slider', xAxisIndex: 0, bottom: 3, height: 16, textStyle: { color: muted } }]
      option.grid = { ...option.grid, bottom: 90 }
    }
  }
  switch (model.kind) {
    case 'line':
    case 'area':
    case 'bar':
    case 'stacked-bar':
      axes(model.categories)
      option.tooltip = { ...option.tooltip, trigger: 'axis' }
      option.series = model.series.map(series => ({ name: series.name, type: model.kind === 'line' || model.kind === 'area' ? 'line' : 'bar', data: series.values, smooth: false, connectNulls: false, showSymbol: model.categories.length <= 100, symbolSize: 6, ...(model.kind === 'area' ? { areaStyle: { opacity: .2 } } : {}), ...(model.kind === 'stacked-bar' ? { stack: 'total' } : {}), emphasis: { focus: 'series' } }))
      break
    case 'pie':
    case 'donut':
      option.legend = { ...option.legend, top: undefined, bottom: 5 }
      option.series = [{ type: 'pie', radius: model.kind === 'donut' ? ['40%', '65%'] : '65%', center: ['50%', '48%'], data: model.data, label: { color: ink, overflow: 'truncate', width: 90 }, minShowLabelAngle: 8, avoidLabelOverlap: true }]
      break
    case 'scatter':
    case 'bubble': {
      axes()
      const maximumSize = Math.max(...model.series.flatMap(series => series.points.map(point => point.size))) || 1
      option.series = model.series.map(series => ({ type: 'scatter', name: series.name, symbol: 'circle', symbolSize: model.kind === 'bubble' ? (data: number[]) => Math.sqrt(Math.max(0, data[2]) / maximumSize) * 44 : 7, data: series.points.map(point => [point.x, point.y, point.size]), emphasis: { focus: 'series' }, itemStyle: { opacity: .78 } }))
      break
    }
    case 'histogram': {
      const bins = model.series[0]?.bins ?? []
      axes(bins.map((bin, index) => `[${tick(bin.start)}, ${tick(bin.end)}${index === bins.length - 1 ? ']' : ')'}`))
      option.xAxis = {
        ...option.xAxis,
        nameGap: 54,
        axisLabel: {
          color: muted, fontSize: 10, lineHeight: 13, hideOverlap: true, showMinLabel: true, showMaxLabel: true,
          formatter: (value: string | number) => String(value).replace(', ', ',\n')
        }
      }
      option.grid = { ...option.grid, bottom: bins.length > 40 ? 110 : 86 }
      option.tooltip = { ...option.tooltip, trigger: 'axis' }
      option.series = model.series.map(series => ({ type: 'bar', name: series.name, barGap: '5%', barCategoryGap: '5%', data: series.bins.map(bin => bin.count) }))
      break
    }
    case 'boxplot':
      axes(model.categories)
      option.series = [{ type: 'boxplot', data: model.boxes.map(box => [box.min, box.q1, box.median, box.q3, box.max]) }, { type: 'scatter', name: uiText('Outliers'), symbolSize: 5, data: model.boxes.flatMap((box, index) => box.outliers.map(value => [index, value])) }]
      break
    case 'heatmap':
      axes(model.xCategories)
      option.grid = { ...option.grid, bottom: 100 }
      if (model.xCategories.length > 40) {
        option.dataZoom = [{ type: 'inside', xAxisIndex: 0, filterMode: 'none' }, { type: 'slider', xAxisIndex: 0, bottom: 45, height: 16, textStyle: { color: muted } }]
        option.grid = { ...option.grid, bottom: 135 }
      }
      option.yAxis = { type: 'category', data: model.yCategories, name: config.yLabel, axisLabel: { color: muted, overflow: 'truncate', width: 90, hideOverlap: true }, splitArea: { show: true } }
      option.visualMap = { min: model.min, max: model.max > model.min ? model.max : model.min + 1, calculable: false, orient: 'horizontal', left: 'center', bottom: 5, textStyle: { color: muted }, inRange: { color: dark ? ['#273c59', '#63c1ed'] : ['#edf5fc', '#1866af'] } }
      option.series = [{ type: 'heatmap', data: model.cells, label: { show: model.cells.length <= 80, color: ink }, emphasis: { itemStyle: { borderColor: ink, borderWidth: 1 } } }]
      break
    case 'radar': {
      const maximum = Math.max(...model.series.flatMap(series => series.values.map(value => value ?? 0))) || 1
      option.radar = { indicator: model.categories.map(name => ({ name, max: maximum, min: 0 })), center: ['50%', '55%'], radius: '60%', axisName: { color: muted, width: 90, overflow: 'truncate' }, splitLine: { lineStyle: { color: grid } } }
      option.series = [{ type: 'radar', data: model.series.map(series => ({ name: series.name, value: series.values.map(value => value as number) })), areaStyle: { opacity: .1 } }]
      break
    }
  }
  return option
}

export function mountChart(element: HTMLDivElement, model: ChartModel, config: ChartConfig, dark: boolean, view?: ChartViewState): EChartsType {
  const chart = init(element, undefined, { renderer: 'canvas', devicePixelRatio: Math.min(2, window.devicePixelRatio || 1) })
  try {
    chart.setOption(applyChartView(chartOptions(model, config, dark), view), { notMerge: true, lazyUpdate: false })
    return chart
  } catch (error) {
    chart.dispose()
    throw error
  }
}

export function chartSvg(model: ChartModel, config: ChartConfig, dark: boolean, width = 1200, height = 800, background = 'transparent', view?: ChartViewState): string {
  const chart = init(null, undefined, { renderer: 'svg', ssr: true, width, height })
  try {
    chart.setOption(applyChartView(chartOptions(model, config, dark, background), view), { notMerge: true })
    return chart.renderToSVGString()
  } finally { chart.dispose() }
}
