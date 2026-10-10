import { describe, expect, it } from 'vitest'
import { changeChartKind, chartCellText, editChartCell, newChartTable, reconcileChartMapping, renameChartColumn } from './editor'
import { buildChartModel } from './model'
import { defaultChartConfig } from './examples'
import { CHART_KINDS } from './types'

describe('chart table editing', () => {
  it.each(CHART_KINDS)('starts an editable table compatible with the selected %s chart', kind => {
    const table = newChartTable(kind)
    expect(buildChartModel(table, defaultChartConfig(table, kind)).kind).toBe(kind)
  })
  it('preserves text literals, blank text, null and signed zero as explicit cell types', () => {
    for (const text of ['001', 'null', '=SUM(A1)', '', ' 12 ']) expect(editChartCell(text, 'text')).toBe(text)
    expect(editChartCell('null', 'null')).toBeNull()
    expect(editChartCell('1e2', 'number')).toBe(100)
    expect(Object.is(editChartCell('-0', 'number'), -0)).toBe(true)
    expect(chartCellText(-0)).toBe('-0')
    expect(chartCellText(null)).toBe('')
  })

  it('rejects ambiguous, transient and unbounded numeric edits without coercion', () => {
    for (const text of ['', ' ', '001', '-', '1.', 'Infinity', 'NaN', '1e13', '0x10']) expect(() => editChartCell(text, 'number')).toThrow()
    expect(() => editChartCell('x'.repeat(201), 'text')).toThrow()
  })

  it('renames a column without changing data and updates every mapping reference', () => {
    const table = newChartTable()
    const config = { ...defaultChartConfig(table), group: 'Value', size: 'Value' }
    const renamed = renameChartColumn(table, 1, 'Measurements')
    expect(renamed.rows).toEqual(table.rows)
    expect(reconcileChartMapping(renamed, config, { from: 'Value', to: 'Measurements' })).toMatchObject({ y: ['Measurements'], group: 'Measurements', size: 'Measurements' })
    for (const name of ['Category', '', '__proto__', 'x'.repeat(81)]) expect(() => renameChartColumn(table, 1, name)).toThrow()
  })

  it('preserves valid selections across compatible types and restores a remembered selection', () => {
    const table = { columns: ['label', 'a', 'b'], rows: [['one', 1, 2], ['two', 3, 4], ['three', 5, 6]] }
    const line = { ...defaultChartConfig(table), y: ['b'], title: 'Example', bins: 7 }
    const bar = changeChartKind(table, line, 'bar')
    expect(bar).toEqual({ ...line, kind: 'bar' })
    const pie = changeChartKind(table, { ...bar, y: ['a', 'b'] }, 'pie')
    expect(pie.y).toEqual(['a'])
    expect(changeChartKind(table, pie, 'line', line)).toEqual(line)
    const scatter = changeChartKind(table, line, 'scatter')
    expect(scatter.x).toBe('a')
    expect(scatter.y).toEqual(['b'])
    expect(buildChartModel(table, scatter).kind).toBe('scatter')
  })

  it('repairs only deleted mapping columns while preserving titles', () => {
    const table = newChartTable()
    const config = { ...defaultChartConfig(table), title: 'Keep me', y: ['deleted'] }
    expect(reconcileChartMapping(table, config)).toMatchObject({ title: 'Keep me', x: 'Category', y: ['Value'] })
  })

  it('adapts a categorical X to scatter without resetting a valid custom value column', () => {
    const table = { columns: ['label', 'x', 'other', 'chosen'], rows: [['one', 1, 2, 3], ['two', 4, 5, 6]] }
    const current = { ...defaultChartConfig(table), y: ['chosen'], title: 'Retained' }
    expect(changeChartKind(table, current, 'scatter')).toMatchObject({ x: 'x', y: ['chosen'], title: 'Retained' })
  })
})
