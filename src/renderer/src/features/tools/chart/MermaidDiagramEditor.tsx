import { useEffect, useRef, useState } from 'react'
import { DIAGRAM_KINDS, DIAGRAM_EXAMPLES, MAX_DIAGRAM_SOURCE_LENGTH, validateDiagramSource, type DiagramKind } from '@shared/chart-diagrams'
import { useI18n } from '@renderer/i18n'
import { messageKey } from '@shared/i18n/message-key'
import { CodeEditor } from '@renderer/components/ui/CodeEditor'
import { ToolWorkspace } from '@renderer/components/ui/ToolWorkspace'
import { DIAGRAM_LABELS, chartError } from './chart-ui'
import { chartPng, downloadChartBlob, readChartFile } from './chart-export'
import { useChartTheme } from './useChartTheme'
import './chart-studio.css'

type DiagramResult = { svg: string; source: string; kind: DiagramKind; dark: boolean; width: number }

export default function MermaidDiagramEditor({ source, kind, onChange, onBusyChange }: { source: string; kind: DiagramKind; onChange: (source: string, kind: DiagramKind) => void; onBusyChange: (busy: boolean) => void }): JSX.Element {
  const { t } = useI18n()
  const dark = useChartTheme()
  const setKind = (next: DiagramKind): void => onChange(source, next)
  const setSource = (next: string): void => onChange(next, kind)
  const [result, setResult] = useState<DiagramResult | null>(null)
  const [image, setImage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [zoom, setZoom] = useState('fit')
  const [imageSize, setImageSize] = useState('1200')
  const [sourceRevision, setSourceRevision] = useState(0)
  useEffect(() => { onBusyChange(busy); return () => onBusyChange(false) }, [busy, onBusyChange])
  const generation = useRef(0)
  const importRef = useRef<HTMLInputElement>(null)
  const stale = !!result && (result.source !== source || result.kind !== kind || result.dark !== dark)
  const imageReady = !!result && !stale && !busy
  useEffect(() => () => { generation.current++ }, [])
  useEffect(() => {
    if (!result) { setImage(''); return }
    const url = URL.createObjectURL(new Blob([result.svg], { type: 'image/svg+xml' }))
    setImage(url)
    return () => URL.revokeObjectURL(url)
  }, [result])
  const edit = (value: string): void => { generation.current++; setSource(value); setError(null); setStatus('') }
  const draw = async (): Promise<void> => {
    if (busy) return
    const operation = ++generation.current
    setError(null); setStatus('Rendering…'); setBusy(true)
    try {
      validateDiagramSource(source, kind)
      const { renderDiagram } = await import('./diagram-engine')
      const svg = await renderDiagram(source, kind, dark)
      if (operation !== generation.current) return
      const width = Number(new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement.getAttribute('width'))
      setResult({ svg, source, kind, dark, width }); setStatus('Diagram ready'); setZoom('fit')
    } catch (failure) {
      if (operation === generation.current) { setError(chartError(failure, 'Could not draw this diagram. Check its syntax.')); setStatus('') }
    } finally { if (operation === generation.current) setBusy(false) }
  }
  const example = (): void => { edit(DIAGRAM_EXAMPLES[kind]); setSourceRevision(value => value + 1); setError(null) }
  const importFile = async (file: File): Promise<void> => {
    const operation = ++generation.current
    setBusy(true); setError(null)
    try {
      const text = await readChartFile(file, MAX_DIAGRAM_SOURCE_LENGTH)
      const header = text.split(/\r?\n/).find(line => line.trim() && !line.trim().startsWith('%%'))?.trim() ?? ''
      const nextKind: DiagramKind = header.startsWith('sequenceDiagram') ? 'sequence' : header.startsWith('classDiagram') ? 'class' : header.startsWith('erDiagram') ? 'er' : header.startsWith('stateDiagram') ? 'state' : header.startsWith('gantt') ? 'gantt' : 'flowchart'
      validateDiagramSource(text, nextKind)
      const { renderDiagram } = await import('./diagram-engine')
      await renderDiagram(text, nextKind, dark)
      if (operation !== generation.current) return
      onChange(text, nextKind); setSourceRevision(value => value + 1); setStatus('Data loaded')
    } catch (failure) { if (operation === generation.current) setError(chartError(failure, 'Enter valid diagram source.')) }
    finally { if (operation === generation.current) setBusy(false) }
  }
  const exportImage = async (png: boolean): Promise<void> => {
    if (!imageReady || !result) return
    const operation = ++generation.current
    setBusy(true); setError(null)
    try {
      let blob: Blob
      if (png) {
        const svg = new DOMParser().parseFromString(result.svg, 'image/svg+xml').documentElement
        const box = (svg.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number)
        const ratio = box[3] / box[2]
        if (!Number.isFinite(ratio) || ratio <= 0) throw new Error('Invalid image dimensions')
        let width = Number(imageSize), height = Math.max(1, Math.round(width * ratio))
        const factor = Math.min(1, 4096 / height, Math.sqrt(8 * 1024 * 1024 / (width * height)))
        width = Math.max(1, Math.floor(width * factor)); height = Math.max(1, Math.floor(height * factor))
        blob = await chartPng(result.svg, width, height)
      } else blob = new Blob([result.svg], { type: 'image/svg+xml' })
      if (operation === generation.current) downloadChartBlob(blob, png ? 'diagram.png' : 'diagram.svg')
    } catch { if (operation === generation.current) setError('Could not export this image. Try SVG or a smaller image.') }
    finally { if (operation === generation.current) setBusy(false) }
  }
  const clear = (): void => { generation.current++; setSource(''); setSourceRevision(value => value + 1); setResult(null); setError(null); setStatus('') }
  const exportSource = (): void => {
    const blob = new Blob([source], { type: 'text/plain;charset=utf-8' })
    if (blob.size > MAX_DIAGRAM_SOURCE_LENGTH) { setError('Diagram source exceeds 16 KiB. Split it into smaller diagrams.'); return }
    downloadChartBlob(blob, 'diagram.mmd')
  }
  return <div data-mermaid-editor className="chart-studio h-full min-h-0 p-3 sm:p-4">
    <ToolWorkspace purpose={messageKey('Draw flowcharts, sequence, ER, class, state and Gantt diagrams from local text.')} busy={busy} hasResult={!!result} error={error} emptyTitle={messageKey('No diagram yet')} emptyDescription={messageKey('Edit the source, then draw to update the preview.')} busyDescription={messageKey('Rendering…')}
      toolbar={<>
        <button type="button" className="mac-btn-primary" disabled={busy || !source.trim()} onClick={() => void draw()}>{t('Draw diagram')}</button>
        <button type="button" className="mac-btn-secondary" disabled={busy} onClick={() => importRef.current?.click()}>{t('Import diagram')}</button>
        <button type="button" className="mac-btn-secondary" disabled={busy} onClick={example}>{t('Load diagram example')}</button>
        <button type="button" className="mac-btn-ghost" disabled={busy || !source && !result} onClick={clear}>{t('Clear')}</button>
        <input ref={importRef} data-diagram-import className="hidden" type="file" accept=".mmd,.mermaid,.txt" disabled={busy} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void importFile(file) }} />
      </>}
      input={<>
        <label className="block space-y-1.5 text-[12px] font-medium"><span>{t('Diagram type')}</span><select aria-label={t('Diagram type')} className="mac-input block w-full" value={kind} disabled={busy} onChange={event => { generation.current++; setKind(event.target.value as DiagramKind); setError(null); setStatus('') }}>{DIAGRAM_KINDS.map(value => <option key={value} value={value}>{t(DIAGRAM_LABELS[value])}</option>)}</select></label>
        <CodeEditor key={sourceRevision} value={source} language="text" issue={null} readOnly={busy} maxLength={MAX_DIAGRAM_SOURCE_LENGTH} maxBytes={MAX_DIAGRAM_SOURCE_LENGTH} onLimit={() => setError('Diagram source exceeds 16 KiB. Split it into smaller diagrams.')} className="chart-input-editor" label={t('Diagram source')} onChange={edit} onRun={() => void draw()} />
        <p className="text-[12px] leading-relaxed text-mac-label-secondary">{t('Edit the source, then draw to update the preview.')}</p>
        <button type="button" className="mac-btn-secondary" disabled={busy || !source.trim()} onClick={exportSource}>{t('Export source')}</button>
        <p className="text-[12px] text-mac-label-secondary">{t('Data stays in memory. Export a project to continue later.')}</p>
      </>}
      details={<><p>{t('Local diagrams use a bounded syntax subset. Links, images, HTML and embedded configuration are disabled.')}</p><p>{t('Native export can be reviewed as SVG or PNG. Source text is preserved separately.')}</p></>}>
      {result && <>
        {stale && <p role="status" className="rounded-lg border border-mac-separator bg-mac-control p-3 text-[12px]">{t('Preview is out of date. Draw again before exporting.')}</p>}
        <div className="chart-preview-surface">
          <div className="flex flex-wrap items-center gap-3 border-b border-mac-separator p-3">
            <label className="flex flex-wrap items-center gap-2 text-[12px]"><span>{t('Zoom')}</span><select aria-label={t('Zoom')} className="mac-input !w-auto" value={zoom} onChange={event => setZoom(event.target.value)}><option value="fit">{t('Fit')}</option>{[100, 150, 200].map(value => <option key={value} value={value}>{value}%</option>)}</select></label>
            <button type="button" className="mac-btn-ghost" onClick={() => setZoom('fit')}>{t('Fit')}</button>
          </div>
          <div className="diagram-preview" dir="ltr"><div className={zoom === 'fit' ? 'diagram-fit' : undefined} style={{ width: zoom === 'fit' ? '100%' : `${result.width * Number(zoom) / 100}px`, minWidth: zoom === 'fit' ? '100%' : `${result.width * Number(zoom) / 100}px` }}>{image && <img data-diagram-image src={image} alt={t('Diagram preview')} onError={() => { setError('Could not draw this diagram. Check its syntax.'); setResult(null) }} />}</div></div>
        </div>
        <div className="space-y-3 rounded-mac-lg border border-mac-separator bg-mac-surface p-3">
          <label className="block space-y-1.5 text-[12px] font-medium"><span>{t('PNG size')}</span><select aria-label={t('PNG size')} className="mac-input block w-full" disabled={busy} value={imageSize} onChange={event => setImageSize(event.target.value)}>{['600', '1200', '2400'].map(size => <option key={size} value={size}>{size}px</option>)}</select></label>
          <div className="flex flex-wrap gap-2"><button type="button" className="mac-btn-secondary" disabled={!imageReady} onClick={() => void exportImage(false)}>{t('Export SVG')}</button><button type="button" className="mac-btn-secondary" disabled={!imageReady} onClick={() => void exportImage(true)}>{t('Export PNG')}</button></div>
        </div>
      </>}
    </ToolWorkspace>
    <span className="sr-only" role="status" aria-live="polite">{status && t(status)}</span>
  </div>
}
