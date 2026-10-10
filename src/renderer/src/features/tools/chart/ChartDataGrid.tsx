import { useEffect, useRef, useState } from 'react'
import { CHART_LIMITS, chartCellText, editChartCell, renameChartColumn, validateChartTable, type ChartCell, type ChartCellType, type ChartTable } from '@shared/chart'
import { useI18n } from '@renderer/i18n'
import { chartError } from './chart-ui'
import './chart-data-grid.css'

const PAGE_ROWS = 25
const cellType = (value: ChartCell): ChartCellType => value === null ? 'null' : typeof value === 'number' ? 'number' : 'text'

function CellEditor({ value, row, column, disabled, onCommit, onPending }: { value: ChartCell; row: number; column: string; disabled: boolean; onCommit: (value: ChartCell) => boolean; onPending: (pending: boolean) => void }): JSX.Element {
  const { t } = useI18n()
  const [text, setText] = useState(() => chartCellText(value))
  const [type, setType] = useState(() => cellType(value))
  const [invalid, setInvalid] = useState(false)
  const pendingCallback = useRef(onPending)
  pendingCallback.current = onPending
  useEffect(() => {
    setText(chartCellText(value)); setType(cellType(value)); setInvalid(false); pendingCallback.current(false)
  }, [value])
  useEffect(() => () => pendingCallback.current(false), [])
  const reset = (): void => { setText(chartCellText(value)); setType(cellType(value)); setInvalid(false); onPending(false) }
  const commit = (nextText = text, nextType = type): void => {
    try {
      const next = editChartCell(nextText, nextType)
      const accepted = Object.is(next, value) || onCommit(next)
      setInvalid(!accepted); onPending(!accepted)
    } catch { setInvalid(true); onPending(true) }
  }
  return <div className="chart-grid-cell" data-chart-cell={`${row}:${column}`}>
    <input className="mac-input" aria-label={t('Cell value, row {row}, column {column}', { row: row + 1, column })} aria-invalid={invalid} title={invalid ? t('Enter a finite number, choose text, or press Escape to cancel.') : undefined}
      value={text} disabled={disabled || type === 'null'} placeholder={type === 'null' ? '∅' : ''} maxLength={CHART_LIMITS.cellChars} inputMode={type === 'number' ? 'decimal' : 'text'}
      onChange={event => { setText(event.target.value); setInvalid(false); onPending(true) }} onBlur={() => commit()}
      onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() } else if (event.key === 'Escape') { event.preventDefault(); reset() } }} />
    <select className="mac-input chart-grid-type" aria-label={t('Cell type, row {row}, column {column}', { row: row + 1, column })} disabled={disabled} value={type}
      onChange={event => { const nextType = event.target.value as ChartCellType; const nextText = nextType === 'number' && type === 'null' ? '0' : text; setType(nextType); setText(nextText); onPending(true); commit(nextText, nextType) }}>
      <option value="text">{t('Text')}</option><option value="number">{t('Number')}</option><option value="null">{t('Missing')}</option>
    </select>
  </div>
}

function ColumnEditor({ column, index, disabled, removable, onRename, onRemove, onPending }: { column: string; index: number; disabled: boolean; removable: boolean; onRename: (name: string) => boolean; onRemove: () => void; onPending: (pending: boolean) => void }): JSX.Element {
  const { t } = useI18n()
  const [name, setName] = useState(column)
  const [invalid, setInvalid] = useState(false)
  const pendingCallback = useRef(onPending)
  pendingCallback.current = onPending
  useEffect(() => { setName(column); setInvalid(false); pendingCallback.current(false) }, [column])
  useEffect(() => () => pendingCallback.current(false), [])
  const commit = (): void => { const accepted = name === column || onRename(name); setInvalid(!accepted); onPending(!accepted) }
  return <div className="chart-grid-column">
    <input className="mac-input" aria-label={t('Column {column} name', { column: index + 1 })} value={name} maxLength={CHART_LIMITS.columnChars} disabled={disabled} aria-invalid={invalid}
      onChange={event => { setName(event.target.value); setInvalid(false); onPending(true) }} onBlur={commit}
      onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() } else if (event.key === 'Escape') { event.preventDefault(); setName(column); setInvalid(false); onPending(false) } }} />
    <button className="mac-btn-ghost chart-grid-remove" type="button" aria-label={t('Remove column {column}', { column })} title={t('Remove column {column}', { column })} disabled={disabled || !removable} onClick={onRemove}>×</button>
  </div>
}

export function ChartDataGrid({ table, disabled, onChange, onPending, onError }: { table: ChartTable; disabled: boolean; onChange: (next: ChartTable, rename?: { from: string; to: string }) => void; onPending: (pending: boolean) => void; onError: (error: string) => void }): JSX.Element {
  const { t } = useI18n()
  const [page, setPage] = useState(0)
  const [columnName, setColumnName] = useState('')
  const [columnType, setColumnType] = useState<'text' | 'number' | 'null'>('number')
  const pending = useRef(new Set<string>())
  const pageCount = Math.max(1, Math.ceil(table.rows.length / PAGE_ROWS))
  const currentPage = Math.min(page, pageCount - 1)
  const start = currentPage * PAGE_ROWS
  const hasPending = pending.current.size > 0
  const markPending = (id: string, value: boolean): void => { if (value) pending.current.add(id); else pending.current.delete(id); onPending(pending.current.size > 0) }
  const commit = (next: ChartTable, rename?: { from: string; to: string }): boolean => {
    try { onChange(validateChartTable(next), rename); return true }
    catch (failure) { onError(chartError(failure, 'Invalid table edit. Check the column name or value.')); return false }
  }
  const addRow = (): void => {
    const row = table.columns.map((_, index): ChartCell => {
      const numeric = table.rows.every(values => values[index] === null || typeof values[index] === 'number') && table.rows.some(values => typeof values[index] === 'number')
      if (numeric) return 0
      if (table.rows.every(values => values[index] === null)) return null
      if (index !== 0) return ''
      let suffix = table.rows.length + 1
      while (table.rows.some(values => values[index] === `Item ${suffix}`)) suffix++
      return `Item ${suffix}`
    })
    if (commit({ ...table, rows: [...table.rows, row] })) setPage(Math.floor(table.rows.length / PAGE_ROWS))
  }
  const addColumn = (): void => {
    const name = columnName || (() => { let index = table.columns.length + 1; while (table.columns.includes(`Column ${index}`)) index++; return `Column ${index}` })()
    const value = columnType === 'number' ? 0 : columnType === 'null' ? null : ''
    if (commit({ columns: [...table.columns, name], rows: table.rows.map(row => [...row, value]) })) setColumnName('')
  }
  return <section data-chart-grid aria-label={t('Data table')} className="chart-data-grid space-y-3">
    <div className="flex items-center justify-between gap-2"><h2 className="text-[13px] font-semibold">{t('Data table')}</h2><span className="text-[11px] text-mac-label-secondary">{t('{rows} rows · {columns} columns', { rows: table.rows.length, columns: table.columns.length })}</span></div>
    <div className="chart-grid-scroll"><table><thead><tr><th scope="col" className="chart-grid-row-number">#</th>{table.columns.map((column, index) => <th key={index} scope="col"><ColumnEditor column={column} index={index} disabled={disabled} removable={table.columns.length > 1 && !hasPending}
      onPending={value => markPending(`column:${index}`, value)} onRename={name => { try { const next = renameChartColumn(table, index, name); return commit(next, { from: column, to: name }) } catch (failure) { onError(chartError(failure, 'Invalid table edit. Check the column name or value.')); return false } }}
      onRemove={() => commit({ columns: table.columns.filter((_, cell) => cell !== index), rows: table.rows.map(row => row.filter((_, cell) => cell !== index)) })} /></th>)}<th scope="col"><span className="sr-only">{t('Actions')}</span></th></tr></thead>
      <tbody>{table.rows.slice(start, start + PAGE_ROWS).map((row, index) => { const absolute = start + index; return <tr key={absolute}><th scope="row" className="chart-grid-row-number">{absolute + 1}</th>{row.map((value, cell) => <td key={cell}><CellEditor value={value} row={absolute} column={table.columns[cell]} disabled={disabled}
        onPending={value => markPending(`${absolute}:${cell}`, value)} onCommit={value => commit({ ...table, rows: table.rows.map((values, rowIndex) => rowIndex === absolute ? values.map((existing, columnIndex) => columnIndex === cell ? value : existing) : values) })} /></td>)}
        <td><button className="mac-btn-ghost chart-grid-remove" type="button" aria-label={t('Remove row {row}', { row: absolute + 1 })} title={t('Remove row {row}', { row: absolute + 1 })} disabled={disabled || hasPending || table.rows.length === 1} onClick={() => commit({ ...table, rows: table.rows.filter((_, rowIndex) => rowIndex !== absolute) })}>×</button></td></tr> })}</tbody></table></div>
    <div className="flex flex-wrap items-center gap-2"><button type="button" className="mac-btn-secondary" disabled={disabled || hasPending || table.rows.length >= CHART_LIMITS.rows} onClick={addRow}>{t('Add row')}</button>
      <div className="chart-grid-add-column"><input className="mac-input" aria-label={t('New column name')} placeholder={t('New column name')} maxLength={CHART_LIMITS.columnChars} value={columnName} disabled={disabled || table.columns.length >= CHART_LIMITS.columns} onChange={event => setColumnName(event.target.value)} />
        <select className="mac-input" aria-label={t('New column type')} value={columnType} disabled={disabled || table.columns.length >= CHART_LIMITS.columns} onChange={event => setColumnType(event.target.value as typeof columnType)}><option value="number">{t('Number')}</option><option value="text">{t('Text')}</option><option value="null">{t('Missing')}</option></select>
        <button type="button" className="mac-btn-secondary" disabled={disabled || hasPending || table.columns.length >= CHART_LIMITS.columns} onClick={addColumn}>{t('Add column')}</button></div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-mac-label-secondary"><span>{t('Rows {start}–{end} of {total}', { start: start + 1, end: Math.min(start + PAGE_ROWS, table.rows.length), total: table.rows.length })}</span><div className="flex gap-2"><button type="button" className="mac-btn-ghost" disabled={disabled || currentPage === 0 || pending.current.size > 0} onClick={() => setPage(currentPage - 1)}>{t('Previous')}</button><button type="button" className="mac-btn-ghost" disabled={disabled || currentPage === pageCount - 1 || pending.current.size > 0} onClick={() => setPage(currentPage + 1)}>{t('Next')}</button></div></div>
    <p className="text-[11px] leading-relaxed text-mac-label-secondary">{t('Edit cells directly. Enter or click outside to apply; Escape cancels. Cell types preserve text, numbers and missing values.')}</p>
  </section>
}
