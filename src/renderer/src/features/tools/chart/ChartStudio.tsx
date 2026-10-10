import { useEffect, useMemo, useRef, useState } from 'react'
import { CHART_KINDS, CHART_LIMITS, assertChartText, buildChartModel, changeChartKind, chartExample, defaultChartConfig, newChartTable, parseChartInput, parseChartProject, reconcileChartMapping, serializeChartProject, toChartCsv, validateChartConfig, type ChartConfig, type ChartKind, type ChartModel, type ChartProject, type ChartTable } from '@shared/chart'
import { useI18n } from '@renderer/i18n'
import { messageKey } from '@shared/i18n/message-key'
import { CodeEditor } from '@renderer/components/ui/CodeEditor'
import { ToolWorkspace } from '@renderer/components/ui/ToolWorkspace'
import { useUnsavedChanges } from '@renderer/hooks/useUnsavedChanges'
import { ChartPreview } from './ChartPreview'
import { ChartDataGrid } from './ChartDataGrid'
import { CHART_LABELS, chartError, tableJson } from './chart-ui'
import { chartPng, downloadChartBlob, downloadChartText, readChartFile } from './chart-export'
import { useChartTheme } from './useChartTheme'
import type { ChartViewState } from './chart-engine'
import './chart-studio.css'

type RenderedChart = { model: ChartModel; config: ChartConfig; revision: number; version: number }
type Snapshot = { table: ChartTable; config: ChartConfig; bytes: number }
const emptyConfig = (): ChartConfig => ({ kind: 'line', title: '', x: '', y: [], group: '', size: '', bins: 10, xLabel: '', yLabel: '' })
const projectOf = (table: ChartTable, config: ChartConfig): ChartProject => ({ format: 'devfusion.chart', version: 1, table, config })
const HISTORY_BYTES = 4 * 1024 * 1024

export default function ChartStudio(): JSX.Element {
  const { t } = useI18n()
  const dark = useChartTheme()
  const [source, setSource] = useState('')
  const [format, setFormat] = useState<'json' | 'csv'>('json')
  const [sourceDirty, setSourceDirty] = useState(false)
  const [sourceRevision, setSourceRevision] = useState(0)
  const [gridPending, setGridPending] = useState(false)
  const [table, setTable] = useState<ChartTable | null>(null)
  const [config, setConfig] = useState<ChartConfig>(emptyConfig)
  const [projectChanged, setProjectChanged] = useState(false)
  const [revision, setRevision] = useState(0)
  const [gridVersion, setGridVersion] = useState(0)
  const [rendered, setRendered] = useState<RenderedChart | null>(null)
  const [explicitDrawVersion, setExplicitDrawVersion] = useState(0)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [protectCsv, setProtectCsv] = useState(true)
  const [background, setBackground] = useState('transparent')
  const [imageSize, setImageSize] = useState('1200')
  const [, setHistoryVersion] = useState(0)
  const importRef = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const viewState = useRef<ChartViewState>()
  const remembered = useRef<Partial<Record<ChartKind, ChartConfig>>>({})
  const past = useRef<Snapshot[]>([])
  const future = useRef<Snapshot[]>([])
  useEffect(() => () => { generation.current++ }, [])
  const dirty = sourceDirty || gridPending
  const stale = dirty || rendered?.revision !== revision
  const imageReady = !!rendered && ready && !stale && !busy
  const snapshot = (): Snapshot | null => table ? { table, config, bytes: JSON.stringify({ table, config }).length * 2 } : null
  const boundedPush = (stack: Snapshot[], value: Snapshot): void => {
    if (value.bytes > HISTORY_BYTES) { stack.length = 0; return }
    stack.push(value)
    while (stack.length > 30 || stack.reduce((sum, item) => sum + item.bytes, 0) > HISTORY_BYTES) stack.shift()
  }
  const remember = (): void => { const current = snapshot(); if (current) boundedPush(past.current, current); future.current = []; setHistoryVersion(value => value + 1) }
  const changed = (): void => { generation.current++; if (table) setProjectChanged(true); setRevision(value => value + 1); setError(null); setStatus('') }
  const update = (next: ChartConfig): void => { remember(); setConfig(next); remembered.current[next.kind] = next; changed() }
  const sourceFor = (next: ChartTable, nextFormat: 'json' | 'csv'): string => nextFormat === 'csv' ? toChartCsv(next) : tableJson(next)
  const refreshSource = (next: ChartTable, nextFormat = format): void => {
    try { setSource(sourceFor(next, nextFormat)); setFormat(nextFormat) }
    catch { try { setSource(toChartCsv(next)); setFormat('csv') } catch { setSource('') } }
    setSourceDirty(false)
    setSourceRevision(value => value + 1)
  }
  const commit = (project: ChartProject, nextSource: string, nextFormat: 'json' | 'csv', unsaved = true): void => {
    generation.current++
    setTable(project.table); setConfig(project.config); setSource(nextSource); setFormat(nextFormat)
    remembered.current = { [project.config.kind]: project.config }
    past.current = []; future.current = []; setHistoryVersion(value => value + 1)
    viewState.current = undefined
    setSourceDirty(false); setGridPending(false); setGridVersion(value => value + 1); setProjectChanged(unsaved)
    setRevision(value => value + 1); setError(null); setStatus('Data loaded')
  }
  const parsedSource = (): ChartProject => {
    const next = parseChartInput(source, format)
    let mapping: ChartConfig
    try { mapping = validateChartConfig(next, config) }
    catch { mapping = { ...defaultChartConfig(next, config.kind), title: config.title, xLabel: config.xLabel, yLabel: config.yLabel } }
    return projectOf(next, mapping)
  }
  const apply = (): void => {
    try { commit(parsedSource(), source, format) }
    catch (failure) { setError(chartError(failure, 'Import failed. Choose a bounded UTF-8 CSV, JSON or chart project.')) }
  }
  const saveProject = async (guarded = false): Promise<boolean> => {
    if (gridPending) { setError('Finish or cancel the cell edit before saving.'); return false }
    try {
      const project = sourceDirty ? parsedSource() : table ? projectOf(table, config) : null
      if (!project) return !sourceDirty
      const content = serializeChartProject(project)
      const bridge = window.devutils?.charts
      if (bridge) {
        setBusy(true)
        const saved = await bridge.saveProject({ kind: 'chart', content })
        if (!saved) return false
      } else {
        downloadChartText(content, 'chart.devfusion.json', 'application/json')
        // Browser downloads cannot confirm that the file was saved or that its dialog was accepted.
        if (guarded) return false
      }
      if (sourceDirty) commit(project, source, format, !bridge)
      if (bridge) setProjectChanged(false)
      setError(null); setStatus('Project exported')
      return true
    } catch (failure) { setError(chartError(failure, 'Could not save this project. Check the data and mapping.')); return false }
    finally { setBusy(false) }
  }
  const guard = useUnsavedChanges({ dirty: projectChanged || dirty, busy, onSave: () => saveProject(true) })
  const example = (): void => { const project = chartExample(config.kind); commit(project, tableJson(project.table), 'json') }
  const create = (): void => { const next = newChartTable(config.kind); commit(projectOf(next, defaultChartConfig(next, config.kind)), tableJson(next), 'json') }
  const draw = (reveal = false): void => {
    if (!table || dirty || busy) return
    try {
      const model = buildChartModel(table, config)
      setReady(false); setError(null); setStatus('Rendering…')
      setRendered({ model, config: { ...config, y: [...config.y] }, revision, version: ++generation.current })
      if (reveal) setExplicitDrawVersion(value => value + 1)
    } catch (failure) { setError(chartError(failure, 'Could not render this chart. Reduce the data or check the mapping.')) }
  }
  // The empty tool never imports ECharts. Valid edits follow the first explicit data action.
  useEffect(() => {
    if (!table || dirty || busy || rendered?.revision === revision) return
    const timer = window.setTimeout(draw, 250)
    return () => window.clearTimeout(timer)
  }, [table, config, dirty, revision, busy, rendered?.revision])
  const changeTable = (next: ChartTable, rename?: { from: string; to: string }): void => {
    const schemaChanged = rename || next.columns.length !== table?.columns.length
    const mapping = schemaChanged ? reconcileChartMapping(next, config, rename) : config
    // Grid edits remain within the existing project file budget, including UTF-8 bytes.
    // Incomplete chart mappings can still be edited; model validation belongs to preview/save.
    assertChartText(JSON.stringify(projectOf(next, mapping)))
    remember(); setTable(next); refreshSource(next)
    if (schemaChanged) {
      setConfig(mapping)
      for (const kind of CHART_KINDS) if (remembered.current[kind]) remembered.current[kind] = reconcileChartMapping(next, remembered.current[kind]!, rename)
    }
    changed()
  }
  const undo = (redo: boolean): void => {
    const from = redo ? future.current : past.current, to = redo ? past.current : future.current
    const previous = from.pop(), current = snapshot()
    if (!previous || !current) return
    boundedPush(to, current); setTable(previous.table); setConfig(previous.config); refreshSource(previous.table)
    remembered.current[previous.config.kind] = previous.config
    setGridPending(false); setGridVersion(value => value + 1); setHistoryVersion(value => value + 1); changed()
  }
  const importFile = async (file: File): Promise<void> => {
    const operation = ++generation.current
    setBusy(true); setError(null)
    try {
      const text = await readChartFile(file)
      let project: ChartProject, nextSource: string, nextFormat: 'json' | 'csv'
      const csv = /\.csv$/i.test(file.name)
      const isProject = !csv && text.trimStart().startsWith('{')
      if (isProject) {
        project = parseChartProject(text)
        try { nextSource = tableJson(project.table); nextFormat = 'json' }
        catch { nextSource = toChartCsv(project.table); nextFormat = 'csv' }
      } else {
        nextFormat = csv ? 'csv' : 'json'; nextSource = text
        const next = parseChartInput(text, nextFormat)
        project = projectOf(next, defaultChartConfig(next, config.kind))
      }
      if (operation !== generation.current) return
      commit(project, nextSource, nextFormat, !isProject)
      setBusy(false)
    } catch (failure) {
      if (operation === generation.current) { setError(chartError(failure, 'Import failed. Choose a bounded UTF-8 CSV, JSON or chart project.')); setBusy(false) }
    }
  }
  const exportImage = async (png: boolean): Promise<void> => {
    if (!imageReady || !rendered) return
    const operation = ++generation.current
    setBusy(true); setError(null)
    try {
      const { chartSvg } = await import('./chart-engine')
      const width = Number(imageSize), height = Math.round(width * 2 / 3)
      const svg = chartSvg(rendered.model, rendered.config, background === '#ffffff' ? false : dark, width, height, background, viewState.current)
      const blob = png ? await chartPng(svg, width, height) : new Blob([svg], { type: 'image/svg+xml' })
      if (operation === generation.current) downloadChartBlob(blob, png ? 'chart.png' : 'chart.svg')
    } catch { if (operation === generation.current) setError('Could not export this image. Try SVG or a smaller image.') }
    finally { if (operation === generation.current) setBusy(false) }
  }
  const exportData = (project: boolean): void => {
    if (project) { void saveProject(); return }
    if (!table || dirty || busy) return
    try { downloadChartText(toChartCsv(table, { neutralizeFormulas: protectCsv }), 'chart.csv', 'text/csv;charset=utf-8'); setError(null) }
    catch (failure) { setError(chartError(failure, 'Import failed. Choose a bounded UTF-8 CSV, JSON or chart project.')) }
  }
  const clear = (): void => {
    generation.current++; setSource(''); setTable(null); setConfig(emptyConfig()); setSourceDirty(false); setGridPending(false); setProjectChanged(false)
    past.current = []; future.current = []; remembered.current = {}; viewState.current = undefined; setHistoryVersion(value => value + 1)
    setGridVersion(value => value + 1); setRendered(null); setReady(false); setError(null); setStatus(''); setRevision(value => value + 1)
  }
  const columns = table?.columns ?? []
  const numericColumns = useMemo(() => new Set(table?.columns.filter((_, index) => table.rows.every(row => row[index] === null || typeof row[index] === 'number') && table.rows.some(row => typeof row[index] === 'number')) ?? []), [table])
  const categoricalX = !['histogram', 'boxplot'].includes(config.kind)
  const grouped = ['scatter', 'bubble', 'boxplot', 'heatmap'].includes(config.kind)
  const singleValue = ['pie', 'donut', 'scatter', 'bubble', 'heatmap', 'boxplot'].includes(config.kind)
  const setKind = (kind: ChartKind): void => {
    remembered.current[config.kind] = config
    if (kind !== config.kind) viewState.current = undefined
    update(table ? changeChartKind(table, config, kind, remembered.current[kind]) : { ...config, kind })
  }
  return <div data-chart-studio className="chart-studio h-full min-h-0 p-3 sm:p-4">
    <ToolWorkspace purpose={messageKey('Edit a data table and see your chart update automatically. Import or export files on your device.')}
      busy={busy} hasResult={!!rendered} resultVersion={explicitDrawVersion} error={error} emptyTitle={messageKey('No chart yet')} emptyDescription={messageKey('Create a table, import data or load an example to start.')} busyDescription={messageKey('Rendering…')}
      toolbar={<>
        <button type="button" className="mac-btn-primary" disabled={busy} onClick={() => guard.requestLeave(create)}>{t('New table')}</button>
        <button type="button" className="mac-btn-secondary" disabled={busy} onClick={() => importRef.current?.click()}>{t('Import data or project')}</button>
        <button type="button" className="mac-btn-secondary" disabled={busy} onClick={() => guard.requestLeave(example)}>{t('Load chart example')}</button>
        <button type="button" className="mac-btn-ghost" disabled={!table || dirty || busy} onClick={() => draw(true)}>{t('Draw chart')}</button>
        <button type="button" className="mac-btn-ghost" disabled={busy || dirty || !past.current.length} onClick={() => undo(false)}>{t('Undo')}</button>
        <button type="button" className="mac-btn-ghost" disabled={busy || dirty || !future.current.length} onClick={() => undo(true)}>{t('Redo')}</button>
        <button type="button" className="mac-btn-ghost" disabled={busy || !source && !table} onClick={() => guard.requestLeave(clear)}>{t('Clear')}</button>
        <input ref={importRef} data-chart-import type="file" accept=".csv,.json" className="hidden" disabled={busy} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) guard.requestLeave(() => importFile(file)) }} />
      </>}
      input={<>
        <label className="block space-y-1.5 text-[12px] font-medium"><span>{t('Chart type')}</span><select aria-label={t('Chart type')} className="mac-input block w-full" value={config.kind} disabled={busy || gridPending} onChange={event => setKind(event.target.value as ChartKind)}>{CHART_KINDS.map(kind => <option key={kind} value={kind}>{t(CHART_LABELS[kind])}</option>)}</select></label>
        {table ? <ChartDataGrid key={gridVersion} table={table} disabled={busy || sourceDirty} onChange={changeTable} onPending={pending => { setGridPending(pending); if (!pending && gridPending) setError(null) }} onError={setError} /> : <div className="rounded-lg border border-dashed border-mac-separator p-4 text-[12px] text-mac-label-secondary">{t('Start with a table and edit cells directly, or import a local CSV or JSON file.')}</div>}
        <details data-chart-advanced onToggle={event => { if (event.currentTarget.open && table && !sourceDirty) refreshSource(table) }}>
          <summary className="cursor-pointer text-[12px] font-medium">{t('Advanced: JSON / CSV source')}</summary>
          <div className="mt-3 space-y-3">
            <label className="block space-y-1.5 text-[12px] font-medium"><span>{t('Data format')}</span><select aria-label={t('Data format')} className="mac-input block w-full" value={format} disabled={busy || gridPending} onChange={event => { const next = event.target.value as 'json' | 'csv'; generation.current++; if (table && !sourceDirty) refreshSource(table, next); else setFormat(next); setStatus('') }}><option value="json">JSON</option><option value="csv">CSV</option></select></label>
            <CodeEditor key={`${gridVersion}:${sourceRevision}:${format}`} value={source} language={format === 'json' ? 'json' : 'text'} issue={null} maxLength={CHART_LIMITS.inputChars} label={t('Chart data')} readOnly={busy || gridPending} className="chart-input-editor" onRun={apply} onChange={value => { generation.current++; setSource(value); setSourceDirty(true); setError(null); setStatus('') }} />
            <div className="flex flex-wrap gap-2"><button type="button" className="mac-btn-secondary" disabled={!source.trim() || busy || gridPending} onClick={apply}>{t('Apply data')}</button><button type="button" className="mac-btn-ghost" disabled={!table || !sourceDirty || busy} onClick={() => table && refreshSource(table)}>{t('Revert source')}</button></div>
            {sourceDirty && <p role="status" className="text-[12px] text-mac-label-secondary">{t('Data changed. Apply it before drawing.')}</p>}
          </div>
        </details>
        {table && <section aria-label={t('Mapping')} className="space-y-3 border-t border-mac-separator pt-3">
          <div className="chart-settings-grid">
            {categoricalX && <label className="space-y-1.5 text-[12px] font-medium"><span>{t('Category / X column')}</span><select aria-label={t('Category / X column')} className="mac-input block w-full" value={config.x} disabled={busy} onChange={event => update({ ...config, x: event.target.value })}>{columns.map(column => <option key={column}>{column}</option>)}</select></label>}
            {grouped && <label className="space-y-1.5 text-[12px] font-medium"><span>{t('Group / Y category')}</span><select aria-label={t('Group / Y category')} className="mac-input block w-full" value={config.group} disabled={busy} onChange={event => update({ ...config, group: event.target.value })}>{config.kind !== 'heatmap' && <option value="">{t('No grouping')}</option>}{columns.map(column => <option key={column}>{column}</option>)}</select></label>}
            {config.kind === 'bubble' && <label className="space-y-1.5 text-[12px] font-medium"><span>{t('Bubble size column')}</span><select aria-label={t('Bubble size column')} className="mac-input block w-full" value={config.size} disabled={busy} onChange={event => update({ ...config, size: event.target.value })}>{columns.map(column => <option key={column}>{column}</option>)}</select></label>}
            {config.kind === 'histogram' && <label className="space-y-1.5 text-[12px] font-medium"><span>{t('Histogram bins')}</span><input className="mac-input block w-full" type="number" min={1} max={100} step={1} value={config.bins} disabled={busy} onChange={event => update({ ...config, bins: Number(event.target.value) })} /></label>}
          </div>
          <fieldset disabled={busy || gridPending} className="space-y-2"><legend className="mb-2 text-[12px] font-medium">{t('Value columns')}</legend>
            <div className="chart-values grid gap-2">{columns.map(column => <label key={column} className="flex items-center gap-2 text-[12px]"><input type={singleValue ? 'radio' : 'checkbox'} name="chart-values" value={column} disabled={!numericColumns.has(column) || !singleValue && !config.y.includes(column) && config.y.length >= CHART_LIMITS.selectedSeries} checked={config.y.includes(column)} onChange={() => update({ ...config, y: singleValue ? [column] : config.y.includes(column) ? config.y.filter(value => value !== column) : [...config.y, column] })} /><span className="min-w-0 break-all">{column}</span></label>)}</div>
          </fieldset>
          <label className="block space-y-1.5 text-[12px] font-medium"><span>{t('Chart title')}</span><input className="mac-input block w-full" maxLength={200} value={config.title} disabled={busy} onChange={event => update({ ...config, title: event.target.value })} /></label>
          <div className="chart-settings-grid">{(['xLabel', 'yLabel'] as const).map((key, index) => <label key={key} className="space-y-1.5 text-[12px] font-medium"><span>{t(index ? 'Y axis title' : 'X axis title')}</span><input className="mac-input block w-full" maxLength={120} value={config[key]} disabled={busy} onChange={event => update({ ...config, [key]: event.target.value })} /></label>)}</div>
          <div className="flex flex-wrap gap-2"><button type="button" className="mac-btn-secondary" disabled={gridPending || busy} onClick={() => exportData(true)}>{t('Export project')}</button><button type="button" className="mac-btn-secondary" disabled={dirty || busy} onClick={() => exportData(false)}>{t('Export CSV')}</button></div>
          <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={protectCsv} disabled={busy} onChange={event => setProtectCsv(event.target.checked)} />{t('Protect spreadsheet formulas')}</label>
          <p className="text-[11px] leading-relaxed text-mac-label-secondary">{t('CSV protection prefixes formula-like text with an apostrophe. Project export preserves the original data.')}</p>
        </section>}
        <p className="text-[12px] text-mac-label-secondary">{t('Data stays in memory. Export a project to continue later.')}</p>
      </>}
      details={<><p>{t('Up to 5,000 rows, 24 columns, 8 value series and 12,000 plotted values. Numbers must be finite; missing values are gaps only in line and area charts.')}</p><p>{t('Histogram bins include every sample. Box plots use interpolated quartiles and 1.5×IQR whiskers.')}</p></>}>
      {rendered && <>
        {stale && <p role="status" className="rounded-lg border border-mac-separator bg-mac-control p-3 text-[12px]">{t(sourceDirty ? 'Data changed. Apply it before drawing.' : gridPending ? 'Finish or cancel the cell edit before saving.' : 'Updating chart…')}</p>}
        <div className="chart-preview-surface"><ChartPreview key={gridVersion} model={rendered.model} config={rendered.config} dark={dark} onViewChange={state => { viewState.current = state }} onReady={() => { setReady(true); setStatus('Chart ready') }} onError={() => { setReady(false); setStatus(''); setError('Could not render this chart. Reduce the data or check the mapping.') }} /></div>
        <div className="rounded-mac-lg border border-mac-separator bg-mac-surface p-3 space-y-3">
          <div className="chart-settings-grid">
            <label className="space-y-1.5 text-[12px] font-medium"><span>{t('PNG size')}</span><select aria-label={t('PNG size')} className="mac-input block w-full" disabled={busy} value={imageSize} onChange={event => setImageSize(event.target.value)}>{['600', '1200', '2400'].map(size => <option key={size} value={size}>{size} × {Number(size) * 2 / 3}</option>)}</select></label>
            <label className="space-y-1.5 text-[12px] font-medium"><span>{t('Chart image background')}</span><select aria-label={t('Chart image background')} className="mac-input block w-full" disabled={busy} value={background} onChange={event => setBackground(event.target.value)}><option value="transparent">{t('Transparent background')}</option><option value="#ffffff">{t('White background')}</option></select></label>
          </div>
          <div className="flex flex-wrap gap-2"><button type="button" className="mac-btn-secondary" disabled={!imageReady} onClick={() => void exportImage(false)}>{t('Export SVG')}</button><button type="button" className="mac-btn-secondary" disabled={!imageReady} onClick={() => void exportImage(true)}>{t('Export PNG')}</button></div>
        </div>
      </>}
    </ToolWorkspace>
    {guard.dialog}
    <span className="sr-only" role="status" aria-live="polite">{status && t(status)}</span>
  </div>
}
