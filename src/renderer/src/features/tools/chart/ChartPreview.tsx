import { useEffect, useRef } from 'react'
import type { EChartsType } from 'echarts/core'
import type { ChartConfig, ChartModel } from '@shared/chart/types'
import { useI18n } from '@renderer/i18n'
import type { ChartViewState } from './chart-engine'

export function ChartPreview({ model, config, dark, onReady, onError, onViewChange }: { model: ChartModel; config: ChartConfig; dark: boolean; onReady: () => void; onError: () => void; onViewChange: (state: ChartViewState) => void }): JSX.Element {
  const { t, locale } = useI18n()
  const ref = useRef<HTMLDivElement>(null)
  const callbacks = useRef({ onReady, onError, onViewChange })
  const view = useRef<ChartViewState>()
  callbacks.current = { onReady, onError, onViewChange }
  const kind = useRef(config.kind)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    if (kind.current !== config.kind) { kind.current = config.kind; view.current = undefined }
    let active = true
    let chart: EChartsType | undefined
    let frame = 0
    let engine: typeof import('./chart-engine') | undefined
    let failed = false
    const update = (): void => {
      if (!active || failed || !engine || !element.clientWidth || !element.clientHeight) return
      try {
        if (chart) chart.resize({ animation: { duration: 0 } })
        else {
          chart = engine.mountChart(element, model, config, dark, view.current)
          const capture = (): void => { if (chart && engine) { view.current = engine.captureChartView(chart.getOption()); callbacks.current.onViewChange(view.current) } }
          chart.on('legendselectchanged', capture)
          chart.on('datazoom', capture)
          capture()
          callbacks.current.onReady()
        }
      } catch { failed = true; callbacks.current.onError() }
    }
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    })
    resize.observe(element)
    const start = async (): Promise<void> => {
      try {
        engine = await import('./chart-engine')
        if (!active) return
        update()
      } catch { if (active) callbacks.current.onError() }
    }
    void start()
    return () => { active = false; resize.disconnect(); cancelAnimationFrame(frame); if (chart && engine) view.current = engine.captureChartView(chart.getOption()); chart?.dispose() }
  }, [model, config, dark, locale])
  return <div ref={ref} data-chart-canvas role="img" aria-label={t('Chart preview')} className="h-[420px] w-full min-w-0 sm:h-[480px]" />
}
