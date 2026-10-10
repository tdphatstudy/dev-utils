import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Hand, MousePointer2, Undo2, Redo2, Link2, Copy, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import { DIAGRAM_SHAPES, MAX_DIAGRAM_NODES, MAX_DIAGRAM_EDGES, MAX_DIAGRAM_DOCUMENT_BYTES, emptyDiagramDocument, diagramExampleDocument, diagramDocumentBounds, diagramSvg, parseDiagramDocument, serializeDiagramDocument, validateDiagramDocument, type DiagramDocument, type DiagramNode, type DiagramShape } from '@shared/chart-diagrams/document'
import { alignDiagramSelection, duplicateDiagramSelection, moveDiagramSelection, removeDiagramSelection, type DiagramAlignment } from '@shared/chart-diagrams/editing'
import { messageKey } from '@shared/i18n/message-key'
import { useI18n } from '@renderer/i18n'
import { ToolToolbar, ToolOptions } from '@renderer/components/ui/ToolToolbar'
import { useUnsavedChanges } from '@renderer/hooks/useUnsavedChanges'
import { DiagramCanvas, NodeShape, type CanvasMode } from './DiagramCanvas'
import { useDiagramHistory } from './diagram-history'
import { chartPng, downloadChartBlob, downloadChartText, readChartFile } from './chart-export'
import { useChartTheme } from './useChartTheme'
import './diagram-canvas.css'

const MermaidDiagramEditor = lazy(() => import('./MermaidDiagramEditor'))
const SHAPE_LABELS: Record<DiagramShape, string> = {
  rectangle: messageKey('Rectangle'), rounded: messageKey('Rounded rectangle'), ellipse: messageKey('Ellipse'),
  diamond: messageKey('Decision'), database: messageKey('Database'), note: messageKey('Note')
}
const ALIGN_LABELS: Record<DiagramAlignment, string> = {
  left: messageKey('Align left'), center: messageKey('Align center'), right: messageKey('Align right'),
  top: messageKey('Align top'), middle: messageKey('Align middle'), bottom: messageKey('Align bottom'),
  horizontal: messageKey('Distribute horizontally'), vertical: messageKey('Distribute vertically')
}

export default function CanvasDiagramStudio(): JSX.Element {
  const { t } = useI18n()
  const dark = useChartTheme()
  const history = useDiagramHistory()
  const document = history.document
  const [saved, setSaved] = useState(() => JSON.stringify(emptyDiagramDocument()))
  const [selection, setSelection] = useState<string[]>([])
  const selected = selection.length === 1 ? selection[0] : null
  const setSelected = (id: string | null): void => setSelection(id ? [id] : [])
  const selectedNodes = document.nodes.filter(value => selection.includes(value.id))
  const [snap, setSnap] = useState(false)
  const [mode, setMode] = useState<CanvasMode>('select')
  const [workspace, setWorkspace] = useState<'canvas' | 'source'>('canvas')
  const [connecting, setConnecting] = useState<string | null>(null)
  const [zoom, setZoom] = useState('100')
  const [viewReset, setViewReset] = useState(0)
  const [fitScale, setFitScale] = useState(1)
  const [imageSize, setImageSize] = useState('1200')
  const [busy, setBusy] = useState(false)
  const [sourceBusy, setSourceBusy] = useState(false)
  const [gestureBusy, setGestureBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const panelRef = useRef<HTMLDivElement>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const snapshot = useMemo(() => JSON.stringify(document), [document])
  const current = useRef(snapshot)
  current.current = snapshot
  const dirty = snapshot !== saved
  const locked = busy || sourceBusy || gestureBusy
  const node = document.nodes.find(value => value.id === selected)
  const edge = document.edges.find(value => value.id === selected)
  useEffect(() => () => { generation.current++ }, [])
  useEffect(() => {
    const element = panelRef.current
    if (!element) return
    const update = (): void => {
      const bounds = diagramDocumentBounds(document)
      setFitScale(Math.min(1.5, Math.max(.1, Math.min((element.clientWidth - 24) / bounds.width, (element.clientHeight - 24) / bounds.height))))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [document, workspace])
  useEffect(() => { setSelection(current => { const next = current.filter(id => document.nodes.some(value => value.id === id) || document.edges.some(value => value.id === id)); return next.length === current.length ? current : next }) }, [document])
  useEffect(() => { if (connecting && !document.nodes.some(value => value.id === connecting)) setConnecting(null) }, [document, connecting])
  const commit = (next: DiagramDocument, before?: DiagramDocument): void => {
    try { history.commit(validateDiagramDocument(next), before); generation.current++; setError(null); setStatus('') }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not open this diagram project. Your changes are still here.') }
  }
  const save = async (): Promise<boolean> => {
    const at = current.current
    try {
      const content = serializeDiagramDocument(document)
      if (!window.devutils?.charts?.saveProject) { downloadChartText(content, 'diagram.devfusion.json', 'application/json'); return false }
      setBusy(true)
      const written = await window.devutils.charts.saveProject({ kind: 'diagram', content })
      if (!written || current.current !== at) return false
      setSaved(at); setStatus('Diagram saved'); return true
    } catch { setError('Could not save. Your changes are still here; retry or keep editing.'); return false }
    finally { setBusy(false) }
  }
  const { requestLeave, dialog } = useUnsavedChanges({ dirty, busy: locked, onSave: save })
  const add = (shape: DiagramShape, x?: number, y?: number): void => {
    if (locked || document.nodes.length >= MAX_DIAGRAM_NODES) return
    const width = shape === 'diamond' ? 180 : 160, height = shape === 'diamond' ? 120 : 90
    const position = document.nodes.length % 12
    const next: DiagramNode = { id: `node-${crypto.randomUUID()}`, shape, x: Math.round(Math.max(0, Math.min(5000, x ?? 80 + position % 4 * 200))), y: Math.round(Math.max(0, Math.min(5000, y ?? 80 + Math.floor(position / 4) * 150))), width, height, label: t(SHAPE_LABELS[shape]), fill: dark ? '#283c56' : '#edf5ff', stroke: '#307bd9' }
    commit({ ...document, nodes: [...document.nodes, next] }); setSelected(next.id); setMode('select')
  }
  const connect = (id: string): void => {
    if (locked || document.edges.length >= MAX_DIAGRAM_EDGES) return
    if (!connecting) { setConnecting(id); setSelected(id); return }
    if (connecting !== id && !document.edges.some(value => value.from === connecting && value.to === id)) {
      const next = { id: `edge-${crypto.randomUUID()}`, from: connecting, to: id, label: '' }
      commit({ ...document, edges: [...document.edges, next] }); setSelected(next.id)
    }
    setConnecting(null)
  }
  const remove = (): void => {
    if (!selection.length || locked) return
    commit(removeDiagramSelection(document, selection))
    setSelected(null); setConnecting(null)
  }
  const duplicate = (): void => {
    if (locked) return
    const next = duplicateDiagramSelection(document, selection, () => crypto.randomUUID())
    if (next) { commit(next.document); setSelection(next.selection) }
  }
  const updateNode = (changes: Partial<DiagramNode>): void => {
    if (node && !locked) commit({ ...document, nodes: document.nodes.map(value => value.id === node.id ? { ...node, ...changes } : value) })
  }
  const replace = (next: DiagramDocument, imported = false): void => {
    commit(next); setSelected(null); setConnecting(null); setMode('select'); setWorkspace('canvas')
    setZoom('fit'); setViewReset(value => value + 1)
    if (imported) setSaved(JSON.stringify(next))
  }
  const importProject = async (file: File): Promise<void> => {
    const operation = ++generation.current
    setBusy(true); setError(null)
    try {
      const next = parseDiagramDocument(await readChartFile(file, MAX_DIAGRAM_DOCUMENT_BYTES))
      if (operation !== generation.current) return
      setBusy(false)
      requestLeave(() => replace(next, true))
    } catch { if (operation === generation.current) setError('Could not open this diagram project. Your changes are still here.') }
    finally { if (operation === generation.current) setBusy(false) }
  }
  const exportImage = async (png: boolean): Promise<void> => {
    if (locked || !document.nodes.length) return
    const operation = ++generation.current
    setBusy(true); setError(null)
    try {
      const { svg, width, height } = diagramSvg(document, dark)
      let blob = new Blob([svg], { type: 'image/svg+xml' })
      if (png) {
        const target = Number(imageSize), ratio = height / width
        const scale = Math.min(1, 4096 / (target * ratio), Math.sqrt(8 * 1024 * 1024 / (target * target * ratio)))
        blob = await chartPng(svg, Math.max(1, Math.floor(target * scale)), Math.max(1, Math.floor(target * ratio * scale)))
      }
      if (operation === generation.current) downloadChartBlob(blob, png ? 'diagram.png' : 'diagram.svg')
    } catch { setError('Could not export this image. Try SVG or a smaller image.') }
    finally { if (operation === generation.current) setBusy(false) }
  }
  const changeZoom = (delta: number): void => setZoom(String(Math.max(10, Math.min(400, (zoom === 'fit' ? fitScale * 100 : Number(zoom)) + delta))))
  const fitView = (): void => { setZoom('fit'); setViewReset(value => value + 1) }
  const zoomOptions = [...new Set([10, 25, 50, 75, 100, 125, 150, 175, 200, 300, 400, ...(zoom === 'fit' ? [] : [Number(zoom)])])].sort((a, b) => a - b)
  return <div data-diagram-studio className="diagram-studio" onKeyDown={event => {
    if (locked || (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable="true"]'))) return
    if (event.key === 'Escape') { setConnecting(null); setMode('select'); setSelection([]); return }
    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() === 'z') { event.preventDefault(); if (event.shiftKey) history.redo(); else history.undo() }
      else if (event.key.toLowerCase() === 'y') { event.preventDefault(); history.redo() }
      else if (event.key.toLowerCase() === 's') { event.preventDefault(); void save() }
      else if (event.key.toLowerCase() === 'd') { event.preventDefault(); duplicate() }
      else if (event.key.toLowerCase() === 'a' && event.target instanceof Element && event.target.closest('[data-diagram-viewport]')) { event.preventDefault(); setSelection([...document.nodes.map(value => value.id), ...document.edges.map(value => value.id)]) }
    } else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); remove() }
    else if (selectedNodes.length && event.key.startsWith('Arrow') && event.target instanceof Element && event.target.closest('[data-diagram-viewport]')) {
      event.preventDefault()
      const step = event.shiftKey ? 10 : 1
      commit(moveDiagramSelection(document, selection, event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0, event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0))
    }
    if (!event.ctrlKey && !event.metaKey && event.target instanceof Element && event.target.closest('[data-diagram-viewport]')) {
      if (event.key === '+' || event.key === '=') { event.preventDefault(); changeZoom(25) }
      else if (event.key === '-') { event.preventDefault(); changeZoom(-25) }
      else if (event.key === '0') { event.preventDefault(); fitView() }
    }
  }}>
    <ToolToolbar label={t('Tool actions')}>
      <button className="mac-btn-primary" disabled={locked} onClick={() => void save()}>{t('Save diagram project')}</button>
      <button className="mac-btn-secondary" disabled={locked} onClick={() => importRef.current?.click()}>{t('Open diagram project')}</button>
      <input ref={importRef} data-diagram-project-import type="file" accept=".json" className="hidden" disabled={locked} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void importProject(file) }} />
      <button className="mac-btn-ghost" disabled={locked} onClick={() => requestLeave(() => replace(emptyDiagramDocument(), true))}>{t('New diagram')}</button>
      <button className="mac-btn-ghost" disabled={locked || !history.canUndo} aria-label={t('Undo')} title={t('Undo')} onClick={history.undo}><Undo2 size={16} /></button>
      <button className="mac-btn-ghost" disabled={locked || !history.canRedo} aria-label={t('Redo')} title={t('Redo')} onClick={history.redo}><Redo2 size={16} /></button>
      <div className="diagram-mode-switch" role="group" aria-label={t('Diagram type')}><button className="mac-btn-ghost" disabled={locked} aria-pressed={workspace === 'canvas'} onClick={() => setWorkspace('canvas')}>{t('Canvas')}</button><button className="mac-btn-ghost" disabled={locked} aria-pressed={workspace === 'source'} onClick={() => setWorkspace('source')}>{t('Mermaid source')}</button></div>
      <ToolOptions><button className="mac-btn-secondary" disabled={locked} onClick={() => requestLeave(() => replace(diagramExampleDocument()))}>{t('Load diagram example')}</button><button className="mac-btn-secondary" disabled={locked} onClick={() => { try { downloadChartText(serializeDiagramDocument(document), 'diagram.devfusion.json', 'application/json') } catch { setError('Could not save. Your changes are still here; retry or keep editing.') } }}>{t('Export project')}</button></ToolOptions>
    </ToolToolbar>
    {error && <p role="alert" className="diagram-error">{t(error)}</p>}
    {workspace === 'source' ? <div className="min-h-0 flex-1"><Suspense fallback={<p className="p-4">{t('Rendering…')}</p>}><MermaidDiagramEditor source={document.source?.text ?? ''} kind={document.source?.kind ?? 'flowchart'} onChange={(text, kind) => commit({ ...document, source: { text, kind } })} onBusyChange={setSourceBusy} /></Suspense></div> : <>
      <div className="diagram-canvas-toolbar" role="group" aria-label={t('Diagram canvas')}>
        {([{ value: 'select', label: messageKey('Select'), Icon: MousePointer2 }, { value: 'connect', label: messageKey('Connect'), Icon: Link2 }, { value: 'pan', label: messageKey('Pan canvas'), Icon: Hand }] as const).map(({ value, label, Icon }) => <button key={value} className="mac-btn-ghost" disabled={locked} aria-pressed={mode === value} onClick={() => { setMode(value); setConnecting(null) }}><Icon size={15} /><span>{t(label)}</span></button>)}
        <button className="mac-btn-ghost" disabled={locked || !selectedNodes.length || document.nodes.length + selectedNodes.length > MAX_DIAGRAM_NODES || document.edges.length + document.edges.filter(value => selectedNodes.some(node => node.id === value.from) && selectedNodes.some(node => node.id === value.to)).length > MAX_DIAGRAM_EDGES} aria-label={t('Duplicate shape')} title={t('{action} ({shortcut})', { action: t('Duplicate shape'), shortcut: 'Ctrl/Cmd+D' })} onClick={duplicate}><Copy size={15} /></button>
        <button className="mac-btn-ghost" disabled={locked || !selection.length} aria-label={t('Delete selected')} title={t('Delete selected')} onClick={remove}><Trash2 size={15} /></button>
        <label className="diagram-snap"><input type="checkbox" checked={snap} disabled={locked} onChange={event => setSnap(event.target.checked)} />{t('Snap to grid')}</label>
        <div className="diagram-zoom-controls"><button className="mac-btn-ghost" disabled={locked} aria-label={t('Zoom out')} title={t('{action} ({shortcut})', { action: t('Zoom out'), shortcut: '−' })} onClick={() => changeZoom(-25)}><ZoomOut size={15} /></button><select className="mac-input" disabled={locked} aria-label={t('Zoom')} value={zoom} onChange={event => setZoom(event.target.value)}><option value="fit">{t('Fit')}</option>{zoomOptions.map(value => <option key={value} value={value}>{Math.round(value * 10) / 10}%</option>)}</select><button className="mac-btn-ghost" disabled={locked} aria-label={t('Zoom in')} title={t('{action} ({shortcut})', { action: t('Zoom in'), shortcut: '+' })} onClick={() => changeZoom(25)}><ZoomIn size={15} /></button><button className="mac-btn-ghost" disabled={locked} title={t('{action} ({shortcut})', { action: t('Fit'), shortcut: '0' })} onClick={fitView}>{t('Fit')}</button></div>
      </div>
      <div className="diagram-workspace">
        <aside className="diagram-palette" aria-label={t('Shapes')}><h2>{t('Shapes')}</h2>{DIAGRAM_SHAPES.map(shape => <button key={shape} className="diagram-palette-item" draggable={!locked && document.nodes.length < MAX_DIAGRAM_NODES} disabled={locked || document.nodes.length >= MAX_DIAGRAM_NODES} aria-label={t('Add {shape}', { shape: t(SHAPE_LABELS[shape]) })} onDragStart={event => { event.dataTransfer.setData('application/devfusion-shape', shape); event.dataTransfer.effectAllowed = 'copy' }} onClick={() => add(shape)}><svg viewBox="-5 -5 110 70" aria-hidden="true"><NodeShape node={{ id: 'preview', shape, x: 0, y: 0, width: 100, height: 60, label: '', fill: dark ? '#283c56' : '#edf5ff', stroke: '#307bd9' }} /></svg><span>{t(SHAPE_LABELS[shape])}</span></button>)}</aside>
        <div ref={panelRef} className={`diagram-canvas-panel ${busy || sourceBusy ? 'is-busy' : ''}`}><DiagramCanvas document={document} selected={selection} mode={mode} snap={snap} fit={zoom === 'fit'} reset={viewReset} zoom={zoom === 'fit' ? fitScale : Number(zoom) / 100} onZoom={scale => setZoom(String(scale * 100))} connecting={connecting} select={setSelection} connect={connect} commit={commit} preview={history.preview} add={add} onGestureChange={setGestureBusy} /></div>
        <aside data-diagram-properties className="diagram-properties" aria-label={t('Properties')}>
          <h2>{t('Properties')}</h2>
          <label><span>{t('Diagram title')}</span><input className="mac-input" maxLength={160} disabled={locked} value={document.title} onChange={event => commit({ ...document, title: event.target.value })} /></label>
          {selectedNodes.length > 1 ? <div className="diagram-selection-tools"><p role="status">{t('{count} shapes selected', { count: selectedNodes.length })}</p><label><span>{t('Align shapes')}</span><select className="mac-input" aria-label={t('Align shapes')} disabled={locked} value="" onChange={event => commit(alignDiagramSelection(document, selection, event.target.value as DiagramAlignment))}><option value="" disabled>{t('Align shapes')}</option>{Object.entries(ALIGN_LABELS).map(([value, label]) => <option key={value} value={value} disabled={selectedNodes.length < 3 && (value === 'horizontal' || value === 'vertical')}>{t(label)}</option>)}</select></label></div> : node ? <>
            <label><span>{t('Label')}</span><textarea className="mac-input" maxLength={2000} disabled={locked} value={node.label} onChange={event => updateNode({ label: event.target.value })} /></label>
            <label><span>{t('Shape')}</span><select className="mac-input" disabled={locked} value={node.shape} onChange={event => updateNode({ shape: event.target.value as DiagramShape })}>{DIAGRAM_SHAPES.map(shape => <option key={shape} value={shape}>{t(SHAPE_LABELS[shape])}</option>)}</select></label>
            <div className="diagram-property-grid">{(['width', 'height'] as const).map((key, index) => <label key={key}><span>{t(index ? 'Height' : 'Width')}</span><input className="mac-input" type="number" min={40} max={1200} disabled={locked} value={node[key]} onChange={event => { const next = Number(event.target.value); if (Number.isFinite(next) && next >= 40 && next <= 1200) updateNode({ [key]: next }) }} /></label>)}</div>
            <div className="diagram-property-grid">{(['fill', 'stroke'] as const).map((key, index) => <label key={key}><span>{t(index ? 'Border color' : 'Fill color')}</span><input type="color" disabled={locked} value={node[key].length === 7 ? node[key] : '#307bd9'} onChange={event => updateNode({ [key]: event.target.value })} /></label>)}</div>
          </> : edge ? <label><span>{t('Connection label')}</span><input className="mac-input" maxLength={500} disabled={locked} value={edge.label} onChange={event => commit({ ...document, edges: document.edges.map(value => value.id === edge.id ? { ...edge, label: event.target.value } : value) })} /></label> : <p>{t('Select a shape or connection to edit it.')}</p>}
          <div className="diagram-export"><label><span>{t('PNG size')}</span><select className="mac-input" value={imageSize} disabled={locked} onChange={event => setImageSize(event.target.value)}>{['600', '1200', '2400'].map(value => <option key={value}>{value}</option>)}</select></label><button className="mac-btn-secondary" disabled={locked || !document.nodes.length} onClick={() => void exportImage(false)}>{t('Export SVG')}</button><button className="mac-btn-secondary" disabled={locked || !document.nodes.length} onClick={() => void exportImage(true)}>{t('Export PNG')}</button></div>
        </aside>
      </div>
      <footer className="diagram-footer"><span>{connecting ? t('Choose two shapes to connect them.') : t('Ctrl/Cmd + wheel: zoom · Space + drag: pan · Shift + click: select more')}</span>{connecting && <button className="mac-btn-ghost" onClick={() => setConnecting(null)}>{t('Cancel connection')}</button>}<span>{t('{nodes} shapes · {edges} connections', { nodes: document.nodes.length, edges: document.edges.length })}</span><details className="diagram-shortcuts"><summary>{t('Canvas shortcuts')}</summary><div><p>{t('Trackpad: swipe with two fingers to pan, pinch to zoom. Touchscreen: drag empty space to pan, pinch with two fingers.')}</p><p>{t('Drag shapes onto the canvas. Double-click to edit text.')}</p><p>{t('Drag empty space to select shapes. Ctrl/Cmd+A selects all.')}</p><p>{t('Move shapes with arrow keys. Hold Shift for larger steps.')}</p><p>{t('Ctrl/Cmd+D duplicates · Delete removes · +/− zoom · 0 fits')}</p></div></details></footer>
    </>}
    {dialog}<span className="sr-only" role="status" aria-live="polite">{status && t(status)}</span>
  </div>
}
