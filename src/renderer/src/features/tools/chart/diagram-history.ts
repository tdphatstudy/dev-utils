import { useState } from 'react'
import { emptyDiagramDocument, type DiagramDocument } from '@shared/chart-diagrams/document'

/** Commands hold the whole document so undo restores shapes, connections and source together. */
export function useDiagramHistory(): {
  document: DiagramDocument
  commit: (next: DiagramDocument, before?: DiagramDocument) => void
  preview: (next: DiagramDocument) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
} {
  const [state, setState] = useState<{ document: DiagramDocument; past: DiagramDocument[]; future: DiagramDocument[] }>(() => ({ document: emptyDiagramDocument(), past: [], future: [] }))
  return {
    document: state.document,
    commit: (next, before) => setState(current => {
      const previous = before ?? current.document
      if (JSON.stringify(previous) === JSON.stringify(next)) return current
      return { document: next, past: [...current.past, previous].slice(-30), future: [] }
    }),
    preview: next => setState(current => ({ ...current, document: next })),
    undo: () => setState(current => current.past.length ? { document: current.past[current.past.length - 1], past: current.past.slice(0, -1), future: [current.document, ...current.future].slice(0, 30) } : current),
    redo: () => setState(current => current.future.length ? { document: current.future[0], past: [...current.past, current.document].slice(-30), future: current.future.slice(1) } : current),
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0
  }
}
