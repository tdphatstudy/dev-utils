import { describe, expect, it, vi } from 'vitest'
import { CHART_KINDS, buildChartModel, chartExample, defaultChartConfig, type ChartConfig, type ChartTable } from '@shared/chart'
import { applyChartView, captureChartView, chartOptions, chartSvg } from './chart-engine'

vi.mock('@renderer/i18n', () => ({ t: (value: string) => `translated:${value}` }))

function record(value: unknown): Record<string, unknown> {
  expect(value).not.toBeNull()
  expect(typeof value).toBe('object')
  return value as Record<string, unknown>
}

function series(options: ReturnType<typeof chartOptions>): Record<string, unknown>[] {
  expect(Array.isArray(options.series)).toBe(true)
  return options.series as Record<string, unknown>[]
}

describe('chart renderer options', () => {
  it.each(CHART_KINDS)('maps validated %s data to its rendering series', kind => {
    const project = chartExample(kind)
    const model = buildChartModel(project.table, project.config)
    const options = chartOptions(model, project.config, false)
    expect(options.animation).toBe(false)
    expect(record(options.tooltip).renderMode).toBe('richText')
    expect(record(options.aria).enabled).toBe(true)
    expect(series(options).length).toBeGreaterThan(0)
    const expectedType = {
      line: 'line', area: 'line', bar: 'bar', 'stacked-bar': 'bar', pie: 'pie', donut: 'pie', scatter: 'scatter',
      bubble: 'scatter', histogram: 'bar', boxplot: 'boxplot', heatmap: 'heatmap', radar: 'radar'
    }[kind]
    expect(series(options)[0].type).toBe(expectedType)
    if (kind === 'stacked-bar') expect(series(options).every(item => item.stack === 'total')).toBe(true)
    if (kind === 'pie') expect(series(options)[0].radius).toBe('65%')
    if (kind === 'donut') expect(series(options)[0].radius).toEqual(['40%', '65%'])
    if ('series' in model && 'categories' in model) {
      if (kind === 'radar') expect(record(series(options)[0].data && (series(options)[0].data as unknown[])[0]).value).toEqual(model.series[0].values)
      else {
        expect(record(options.xAxis).data).toEqual(model.categories)
        expect(series(options).map(item => item.data)).toEqual(model.series.map(item => item.values))
      }
    }
    if (model.kind === 'pie' || model.kind === 'donut') expect(series(options)[0].data).toEqual(model.data)
    if (model.kind === 'scatter' || model.kind === 'bubble') {
      expect(series(options).map(item => item.data)).toEqual(model.series.map(item => item.points.map(point => [point.x, point.y, point.size])))
    }
    if (model.kind === 'histogram') expect(series(options).map(item => item.data)).toEqual(model.series.map(item => item.bins.map(bin => bin.count)))
    if (model.kind === 'boxplot') {
      expect(series(options)[0].data).toEqual(model.boxes.map(box => [box.min, box.q1, box.median, box.q3, box.max]))
      expect(series(options)[1].data).toEqual(model.boxes.flatMap((box, index) => box.outliers.map(value => [index, value])))
      expect(series(options)[1].name).toBe('translated:Outliers')
    }
    if (model.kind === 'heatmap') expect(series(options)[0].data).toEqual(model.cells)
  })

  it('retains null gaps and uses straight rather than smoothed data lines', () => {
    const table: ChartTable = { columns: ['release', 'value'], rows: [['a', 1], ['b', null], ['c', 4]] }
    const config = defaultChartConfig(table, 'area')
    const rendered = series(chartOptions(buildChartModel(table, config), config, false))[0]
    expect(rendered.data).toEqual([1, null, 4])
    expect(rendered.connectNulls).toBe(false)
    expect(rendered.smooth).toBe(false)
    expect(rendered.areaStyle).toBeDefined()
  })

  it('keeps nearby large histogram boundaries distinct and marks the final interval inclusive', () => {
    const table: ChartTable = { columns: ['value'], rows: [[1e12 - 1], [1e12]] }
    const config = { ...defaultChartConfig(table, 'histogram'), bins: 10 }
    const model = buildChartModel(table, config)
    if (model.kind !== 'histogram') throw new Error('Wrong chart')
    const options = chartOptions(model, config, false)
    const labels = record(options.xAxis).data as string[]
    expect(new Set(labels).size).toBe(10)
    expect(labels[0]).toBe(`[${model.series[0].bins[0].start}, ${model.series[0].bins[0].end})`)
    expect(labels[9]).toBe(`[${model.series[0].bins[9].start}, ${model.series[0].bins[9].end}]`)
    expect(series(options)[0].data).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 1])
  })

  it('maps bubble areas proportionally for fractional sizes and zero without minimum-dot distortion', () => {
    const table: ChartTable = { columns: ['x', 'y', 'size'], rows: [[1, 1, 0], [2, 2, 0.25], [3, 3, 1], [4, 4, 0.0625]] }
    const config = defaultChartConfig(table, 'bubble')
    const options = chartOptions(buildChartModel(table, config), config, false)
    const scale = series(options)[0].symbolSize as (data: number[]) => number
    expect(scale([1, 1, 0])).toBe(0)
    expect(scale([2, 2, 0.25])).toBe(22)
    expect(scale([3, 3, 1])).toBe(44)
    expect(scale([4, 4, 0.0625])).toBe(11)
    expect((scale([2, 2, 0.25]) / scale([3, 3, 1])) ** 2).toBe(0.25)
    const fractionTable: ChartTable = { columns: ['x', 'y', 'size'], rows: [[1, 2, 0.04], [2, 3, 0.01]] }
    const fractionConfig = defaultChartConfig(fractionTable, 'bubble')
    const fractional = series(chartOptions(buildChartModel(fractionTable, fractionConfig), fractionConfig, false))[0].symbolSize as (data: number[]) => number
    expect(fractional([1, 2, 0.04])).toBe(44)
    expect(fractional([2, 3, 0.01])).toBe(22)
  })

  it('keeps an all-zero bubble-size dataset finite without inventing area', () => {
    const table: ChartTable = { columns: ['x', 'y', 'size'], rows: [[1, 2, 0], [2, 3, 0]] }
    const config = defaultChartConfig(table, 'bubble')
    const scale = series(chartOptions(buildChartModel(table, config), config, false))[0].symbolSize as (data: number[]) => number
    expect(scale([1, 2, 0])).toBe(0)
  })

  it('uses a common zero-based radar scale so different metrics retain their relative magnitudes', () => {
    const table: ChartTable = { columns: ['metric', 'value', 'target'], rows: [['small', 1, 2], ['medium', 10, 12], ['large', 1000, 1200]] }
    const config = defaultChartConfig(table, 'radar')
    const radar = record(chartOptions(buildChartModel(table, config), config, false).radar)
    expect(radar.indicator).toEqual([{ name: 'small', min: 0, max: 1200 }, { name: 'medium', min: 0, max: 1200 }, { name: 'large', min: 0, max: 1200 }])
    const zero: ChartTable = { columns: ['metric', 'value'], rows: [['a', 0], ['b', 0], ['c', 0]] }
    const zeroConfig = defaultChartConfig(zero, 'radar')
    expect(record(chartOptions(buildChartModel(zero, zeroConfig), zeroConfig, false).radar).indicator).toEqual([{ name: 'a', min: 0, max: 1 }, { name: 'b', min: 0, max: 1 }, { name: 'c', min: 0, max: 1 }])
  })

  it('separates large heatmap zoom controls from the color scale and preserves missing cells', () => {
    const table: ChartTable = { columns: ['x', 'group', 'value'], rows: Array.from({ length: 41 }, (_, index) => [`x${index}`, index % 2 ? 'A' : 'B', index]) }
    const config = defaultChartConfig(table, 'heatmap')
    const options = chartOptions(buildChartModel(table, config), config, false)
    const zoom = options.dataZoom as Record<string, unknown>[]
    const slider = zoom.find(item => item.type === 'slider')!
    const visualMap = record(options.visualMap)
    expect(Number(slider.bottom)).toBeGreaterThan(Number(visualMap.bottom) + 20)
    expect(Number(record(options.grid).bottom)).toBeGreaterThan(Number(slider.bottom) + Number(slider.height) + 30)
    expect(zoom[0].filterMode).toBe('none')
    expect(series(options)[0].data).toHaveLength(41)
    expect(record(options.yAxis).data).toEqual(['B', 'A'])
  })

  it('selects a contrasting theme without mutating the data model', () => {
    const project = chartExample('line')
    const model = buildChartModel(project.table, project.config)
    const before = JSON.stringify(model)
    const light = chartOptions(model, project.config, false, '#ffffff')
    const dark = chartOptions(model, project.config, true, '#111111')
    expect(record(light.textStyle).color).not.toBe(record(dark.textStyle).color)
    expect(light.backgroundColor).toBe('#ffffff')
    expect(dark.backgroundColor).toBe('#111111')
    expect(JSON.stringify(model)).toBe(before)
  })

  it('accepts only generated options and never forwards a user formatter or renderer options', () => {
    const project = chartExample('line')
    const malicious = vi.fn()
    const config = { ...project.config, formatter: malicious, tooltip: { formatter: malicious }, renderer: 'html', animation: true, graphic: [{ type: 'image', style: { image: 'https://example.invalid' } }] } as ChartConfig
    const options = chartOptions(buildChartModel(project.table, project.config), config, false)
    expect(record(options.tooltip).formatter).toBeUndefined()
    expect(options.graphic).toBeUndefined()
    expect((options as Record<string, unknown>).renderer).toBeUndefined()
    expect(options.animation).toBe(false)
    expect(malicious).not.toHaveBeenCalled()
  })
})

describe('chart SVG export', () => {
  it('exports hidden legend series and zoom ranges from the current preview view', () => {
    const table: ChartTable = { columns: ['category', 'visible', 'hidden'], rows: Array.from({ length: 60 }, (_, index) => [`item${index}`, index + 1, 1000 + index]) }
    const config = defaultChartConfig(table, 'line')
    const model = buildChartModel(table, config)
    const view = captureChartView({ legend: [{ selected: { visible: true, hidden: false } }], dataZoom: [{ start: 25, end: 50 }, { start: 25, end: 50 }] })
    const option = applyChartView(chartOptions(model, config, false), view)
    expect(record(option.legend).selected).toEqual({ visible: true, hidden: false })
    expect((option.dataZoom as Record<string, unknown>[]).map(zoom => [zoom.start, zoom.end])).toEqual([[25, 50], [25, 50]])
    const full = chartSvg(model, config, false, 1200, 800)
    const current = chartSvg(model, config, false, 1200, 800, 'transparent', view)
    expect(full).not.toEqual(current)
    expect(current).not.toContain('NaN')
    expect(current).not.toContain('Infinity')
    // The hidden series remains listed in the legend but its high-valued axis ticks disappear.
    expect(full).toContain('1,000')
    expect(current).not.toContain('1,000')
  })

  it('copies only safe view fields and rejects invalid zoom without forwarding callbacks', () => {
    const callback = vi.fn()
    const selected = Object.assign(Object.create(null), { __proto__: false, safe: true, invalid: callback })
    const view = captureChartView({ legend: [{ selected, formatter: callback }], dataZoom: [{ start: -1, end: 80 }, { start: 20, end: Infinity }, { start: 60, end: 40 }, { start: 20, end: 80 }], graphic: callback })
    expect(view.legend.safe).toBe(true)
    expect(Object.getPrototypeOf(view.legend)).toBeNull()
    expect(view.legend.invalid).toBeUndefined()
    expect(view.zoom).toEqual([{ start: 20, end: 80 }])
    expect(Object.keys(view)).toEqual(['legend', 'zoom'])
    expect(callback).not.toHaveBeenCalled()
  })

  it.each(CHART_KINDS)('exports a standalone bounded %s SVG from the same model', kind => {
    const project = chartExample(kind)
    const svg = chartSvg(buildChartModel(project.table, project.config), project.config, false, 640, 480, '#ffffff')
    expect(svg).toMatch(/^<svg\b/)
    expect(svg).toContain('width="640"')
    expect(svg).toContain('height="480"')
    expect(svg.length).toBeGreaterThan(500)
    expect(svg.length).toBeLessThan(250000)
    expect(svg).not.toContain('NaN')
    expect(svg).not.toContain('Infinity')
    expect(svg).not.toMatch(/<(?:script|foreignObject|iframe)\b/i)
  })

  it('escapes HTML-looking labels and titles as plain SVG text', () => {
    const table: ChartTable = { columns: ['category', '<img>'], rows: [['<b>x</b>', 1], ['A&B', 2]] }
    const config = { ...defaultChartConfig(table), title: '<script>x</script>', xLabel: '<i>x</i>' }
    const svg = chartSvg(buildChartModel(table, config), config, false, 900, 600)
    expect(svg).toContain('&lt;script&gt;x&lt;/script&gt;')
    expect(svg).toContain('&lt;b&gt;x&lt;/b&gt;')
    expect(svg).toContain('A&amp;B')
    expect(svg).toContain('&lt;img&gt;')
    expect(svg).not.toMatch(/<(?:script|b|img|i)\b/i)
    expect(svg).not.toMatch(/(?:href|src)=["']https?:/i)
  })

  it.each([[400, 400], [600, 400], [1200, 800]])('exports untruncated histogram range boundaries at %i × %i', (width, height) => {
    const table: ChartTable = { columns: ['value'], rows: [[1e12 - 1], [1e12 - 0.5], [1e12]] }
    const config = { ...defaultChartConfig(table, 'histogram'), bins: 10 }
    const model = buildChartModel(table, config)
    if (model.kind !== 'histogram') throw new Error('Wrong chart')
    const options = chartOptions(model, config, false)
    const axisLabel = record(record(options.xAxis).axisLabel)
    expect(axisLabel.overflow).toBeUndefined()
    expect(axisLabel.width).toBeUndefined()
    const format = axisLabel.formatter as (value: string) => string
    const first = model.series[0].bins[0], last = model.series[0].bins[9]
    expect(format(`[${first.start}, ${first.end})`)).toBe(`[${first.start},\n${first.end})`)
    const svg = chartSvg(model, config, false, width, height)
    expect(svg).toContain(`[${first.start},`)
    expect(svg).toContain(`${first.end})`)
    expect(svg).toContain(`[${last.start},`)
    expect(svg).toContain(`${last.end}]`)
    expect(svg).not.toContain('...')
    expect(svg).not.toContain('…')
  })
})
