import { t as uiText, useI18n as useUiLocale } from '@renderer/i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  FilePlus2,
  FolderPlus,
  Home,
  LogOut,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Save,
  Upload
} from 'lucide-react'
import type { DirEntry, DocContent, DocType, VaultStatus } from '@shared/secret-box/types'
import { getContentKind, isBinaryKind } from '@shared/secret-box/content-kinds'
import { NameDialog } from './NameDialog'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'
import { TypeFileEditor } from './editors/TypeFileEditor'
import { cn } from '@renderer/lib/utils'
import { isVaultAccessError } from '@shared/secret-box/access-errors'
import { useVaultDraftRecovery } from '@renderer/hooks/useVaultDraftRecovery'
import { useShortcutSet } from '@renderer/shortcuts/useShortcuts'
import { useUnsavedChanges } from '@renderer/hooks/useUnsavedChanges'
import { SecretBoxEntryGlyph } from './SecretBoxEntryGlyph'
import './secret-box-desktop.css'

type NamePrompt =
  | { kind: 'file'; type: DocType; initial: string }
  | { kind: 'folder'; initial: string }
  | { kind: 'rename'; initial: string; entry: DirEntry }

interface Props {
  status: VaultStatus
  onSignOut: () => void | Promise<void>
  onCreateNew: () => void | Promise<void>
  onRefresh: () => void
}

function isNeedsAccess(e: unknown): boolean {
  return isVaultAccessError(e)
}

export function DesktopDesktop({ status, onSignOut, onCreateNew, onRefresh }: Props): JSX.Element {
  const shortcuts = useShortcutSet()
  useUiLocale()
  const sessionId = status.sessionId ?? ''
  const listVersion = useRef(0)
  const openVersion = useRef(0)
  const saving = useRef(false)
  const mutating = useRef(false)
  const desktopRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLDivElement>(null)
  const wasEditing = useRef(false)
  const activeName = status.vaults.find((v) => v.id === status.activeId)?.name ?? 'Private Box'
  const [cwd, setCwd] = useState('')
  const [entries, setEntries] = useState<DirEntry[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [doc, setDoc] = useState<DocContent | null>(null)
  const [draft, setDraft] = useState('')
  const draftRef = useRef(draft)
  draftRef.current = draft
  const cwdRef = useRef(cwd)
  cwdRef.current = cwd
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [namePrompt, setNamePrompt] = useState<NamePrompt | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; target: DirEntry | null; opener: HTMLElement } | null>(null)
  const recoveryDialog = useVaultDraftRecovery(sessionId, 'document', () =>
    doc && !isBinaryKind(doc.type) && draftRef.current !== doc.content
      ? { kind: 'document', path: doc.relativePath, content: draftRef.current } : null,
    async (checkpoint, restoredSession) => {
      if (!checkpoint.path) throw new Error('Draft document path is missing.')
      const version = openVersion.current
      const file = await window.devutils.privateBox.readFile(checkpoint.path, restoredSession)
      if (version !== openVersion.current) throw new Error('View changed during recovery.')
      if (isBinaryKind(file.type) || file.encoding === 'base64') throw new Error('This document is not editable text.')
      setCwd(file.relativePath.split('/').slice(0, -1).join('/'))
      setDoc(file); setDraft(checkpoint.content); draftRef.current = checkpoint.content
      setSelectedId(file.id); setDirty(checkpoint.content !== file.content)
    })

  const crumbs = useMemo(() => (cwd ? cwd.split('/').filter(Boolean) : []), [cwd])
  const openedEntry: DirEntry | null = doc ? { id: doc.id, name: doc.name, kind: 'file', type: doc.type, relativePath: doc.relativePath, updatedAt: doc.updatedAt } : null
  const selected = entries.find((e) => e.id === selectedId) ?? (openedEntry?.id === selectedId ? openedEntry : null)
  const { requestLeave, dialog: leaveDialog } = useUnsavedChanges({ dirty, busy, onSave: () => save() })
  const affectsDocument = (entry: DirEntry): boolean => Boolean(doc && (doc.relativePath === entry.relativePath || entry.kind === 'dir' && doc.relativePath.startsWith(entry.relativePath + '/')))
  const clearEditor = (): void => {
    openVersion.current++
    setDoc(null)
    setDraft('')
    draftRef.current = ''
    setDirty(false)
  }

  const loadList = useCallback(async (): Promise<void> => {
    if (cwd !== cwdRef.current) return
    const version = ++listVersion.current
    setError(null)
    try {
      const list = await window.devutils.privateBox.list(cwd, sessionId)
      if (version !== listVersion.current) return
      setEntries(list)
    } catch (e) {
      if (version !== listVersion.current) return
      setEntries([])
      if (isNeedsAccess(e)) onSignOut()
      else setError(e instanceof Error ? e.message : 'Failed to list')
    }
  }, [cwd, onSignOut, sessionId])

  useEffect(() => {
    void loadList()
    return () => { listVersion.current++; openVersion.current++ }
  }, [loadList])

  useEffect(() => {
    setCwd('')
    setEntries([])
    setSelectedId(null)
    setDoc(null)
    setDraft('')
    setDirty(false)
  }, [status.activeId])

  useEffect(() => {
    const editing = !!doc
    if (editing === wasEditing.current) return
    wasEditing.current = editing
    const frame = requestAnimationFrame(() => {
      if (editing) {
        const target = editorRef.current?.querySelector<HTMLElement>('.cm-content, [contenteditable="true"], audio, video')
        const focusTarget = target ?? editorRef.current
        focusTarget?.focus({ preventScroll: true })
      } else {
        const target = [...(desktopRef.current?.querySelectorAll<HTMLButtonElement>('[data-box-entry]') ?? [])].find(button => button.dataset.boxEntry === selectedId)
        target?.focus({ preventScroll: true })
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [!!doc, selectedId])

  const openEntry = (entry: DirEntry): void => {
    if (entry.kind === 'file' && doc?.relativePath === entry.relativePath) {
      const editor = editorRef.current
      const focusTarget = editor?.querySelector<HTMLElement>('.cm-content') ?? editor?.querySelector<HTMLElement>('audio, video, button')
      focusTarget?.focus()
      return
    }
    requestLeave(async () => {
      if (entry.kind === 'dir') {
        clearEditor()
        setSelectedId(null)
        setCwd(entry.relativePath)
        return
      }
      const version = ++openVersion.current
      setBusy(true)
      setError(null)
      try {
        const file = await window.devutils.privateBox.readFile(entry.relativePath, sessionId)
        if (version !== openVersion.current) return
        setDoc(file)
        setDraft(file.content)
        draftRef.current = file.content
        setDirty(false)
        setSelectedId(entry.id)
      } catch (e) {
        if (version !== openVersion.current) return
        if (isNeedsAccess(e)) await onSignOut()
        else setError(e instanceof Error ? e.message : 'Open failed')
      } finally {
        if (version === openVersion.current) setBusy(false)
      }
    })
  }

  const save = async (): Promise<boolean> => {
    if (!doc || saving.current || mutating.current) return false
    if (isBinaryKind(doc.type) || doc.encoding === 'base64') {
      setError('Media files are view-only — use Export or re-import to replace')
      return false
    }
    saving.current = true
    const version = openVersion.current
    setBusy(true)
    setError(null)
    try {
      const content = draftRef.current
      if (doc.type === 'json') JSON.parse(content)
      const next = await window.devutils.privateBox.writeFile(doc.relativePath, content, doc.sessionId)
      if (version !== openVersion.current) return false
      setDoc(next)
      setDirty(draftRef.current !== next.content)
      await loadList()
      return version === openVersion.current && draftRef.current === next.content
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
      return false
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  const exportCurrent = async (): Promise<void> => {
    if (!doc || saving.current || mutating.current) return
    mutating.current = true
    setBusy(true)
    setError(null)
    try {
      await window.devutils.privateBox.exportToDisk(doc.relativePath, doc.sessionId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      mutating.current = false
      setBusy(false)
    }
  }

  const handleNameConfirm = async (name: string): Promise<void> => {
    const promptState = namePrompt
    setNamePrompt(null)
    if (!promptState || saving.current || mutating.current) return
    mutating.current = true
    const version = openVersion.current
    const originalDraft = draftRef.current
    setBusy(true)
    setError(null)
    try {
      if (promptState.kind === 'file') {
        const file = await window.devutils.privateBox.createFile(cwd, name, promptState.type, sessionId)
        await loadList()
        if (version !== openVersion.current) return
        if (draftRef.current !== originalDraft) { setError('File created. Your current document changed during creation and remains open.'); return }
        setDoc(file)
        setDraft(file.content)
        draftRef.current = file.content
        setDirty(false)
        setSelectedId(file.id)
      } else if (promptState.kind === 'folder') {
        const rel = cwd ? `${cwd}/${name}` : name
        await window.devutils.privateBox.mkdir(rel, sessionId)
        await loadList()
      } else {
        const updated = await window.devutils.privateBox.rename(
          promptState.entry.relativePath,
          name,
          sessionId
        )
        if (doc && affectsDocument(promptState.entry)) {
          const relativePath = updated.relativePath + doc.relativePath.slice(promptState.entry.relativePath.length)
          const renamed = { ...doc, relativePath, ...(updated.kind === 'file' ? { name: updated.name } : {}) }
          setDoc(renamed)
          const file = await window.devutils.privateBox.readFile(relativePath, sessionId)
          if (version !== openVersion.current) return
          setDoc(file)
          setDirty(draftRef.current !== file.content)
          setSelectedId(updated.id)
        }
        await loadList()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed')
    } finally {
      mutating.current = false
      setBusy(false)
    }
  }

  const removeEntry = (entry: DirEntry): void => {
    const remove = async (): Promise<void> => {
      if (saving.current || mutating.current || !window.confirm(uiText('Delete “{name}”?', { name: entry.name }))) return
      mutating.current = true
      setBusy(true)
      try {
        await window.devutils.privateBox.remove(entry.relativePath, sessionId)
        if (affectsDocument(entry)) clearEditor()
        setSelectedId(null)
        await loadList()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Delete failed')
      } finally {
        mutating.current = false
        setBusy(false)
      }
    }
    if (affectsDocument(entry)) requestLeave(remove)
    else void remove()
  }

  const goTo = (path: string): void => {
    requestLeave(() => {
      clearEditor()
      setSelectedId(null)
      setCwd(path)
    })
  }

  const closeEditor = (): void => {
    requestLeave(clearEditor)
  }

  const startCreateFile = (type: DocType): void => {
    requestLeave(() => setNamePrompt({
      kind: 'file',
      type,
      initial: type === 'json' ? 'document.json' : type === 'markdown' ? 'notes.md' : 'notes.txt'
    }))
  }

  // Global shortcuts while desktop is focused
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || namePrompt || menu || busy || saving.current || document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      const t = e.target as HTMLElement | null
      if (t && !desktopRef.current?.contains(t)) return
      const typing =
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.isContentEditable ||
          t.closest('.cm-editor'))

      if (shortcuts.matches('vault.save', e)) {
        if (doc) {
          e.preventDefault()
          void save()
        }
        return
      }

      if (typing && !e.metaKey && !e.ctrlKey && !e.altKey) return

      if (shortcuts.matches('vault.new-text', e)) {
        e.preventDefault()
        startCreateFile('text')
        return
      }
      if (shortcuts.matches('vault.new-folder', e)) {
        e.preventDefault()
        setNamePrompt({ kind: 'folder', initial: 'New Folder' })
        return
      }
      if (shortcuts.matches('vault.new-json', e)) {
        e.preventDefault()
        startCreateFile('json')
        return
      }
      if (shortcuts.matches('vault.rename', e) && selected && !typing) {
        e.preventDefault()
        setNamePrompt({ kind: 'rename', initial: selected.name, entry: selected })
        return
      }
      if (shortcuts.matches('vault.delete', e) && selected && !typing) {
        e.preventDefault()
        void removeEntry(selected)
        return
      }
      if (shortcuts.matches('vault.open', e) && selected && !typing) {
        e.preventDefault()
        void openEntry(selected)
        return
      }
      if (e.key === 'Escape') {
        if (doc) closeEditor()
        else setSelectedId(null)
        setMenu(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, dirty, selected, namePrompt, menu, busy, draft, cwd, shortcuts])

  const emptyMenuItems: ContextMenuItem[] = [
    { id: 'new-text', label: uiText('New Text File'), shortcut: shortcuts.label('vault.new-text') },
    { id: 'new-md', label: uiText('New Markdown') },
    { id: 'new-json', label: uiText('New JSON'), shortcut: shortcuts.label('vault.new-json') },
    { id: 'sep1', label: '', separator: true },
    { id: 'new-folder', label: uiText('New Folder'), shortcut: shortcuts.label('vault.new-folder') },
    { id: 'import', label: uiText('Import file / media…') },
    { id: 'sep2', label: '', separator: true },
    { id: 'refresh', label: uiText('Refresh') }
  ]

  const itemMenuItems = (entry: DirEntry): ContextMenuItem[] => [
    { id: 'open', label: uiText('Open'), shortcut: shortcuts.label('vault.open') },
    ...(entry.kind === 'file'
      ? [{ id: 'export', label: uiText('Export saved file…') } as ContextMenuItem]
      : []),
    { id: 'sep1', label: '', separator: true },
    { id: 'rename', label: uiText('Rename'), shortcut: shortcuts.label('vault.rename') },
    { id: 'delete', label: uiText('Delete'), shortcut: shortcuts.label('vault.delete'), danger: true },
    { id: 'sep2', label: '', separator: true },
    { id: 'new-text', label: uiText('New Text File') },
    { id: 'new-json', label: uiText('New JSON') },
    { id: 'import', label: uiText('Import file / media…') },
    { id: 'new-folder', label: uiText('New Folder') }
  ]

  const onMenuSelect = (id: string): void => {
    const target = menu?.target
    if (id === 'new-text') startCreateFile('text')
    else if (id === 'new-md') startCreateFile('markdown')
    else if (id === 'new-json') startCreateFile('json')
    else if (id === 'new-folder') setNamePrompt({ kind: 'folder', initial: 'New Folder' })
    else if (id === 'refresh') void loadList()
    else if (id === 'open' && target) void openEntry(target)
    else if (id === 'rename' && target)
      setNamePrompt({ kind: 'rename', initial: target.name, entry: target })
    else if (id === 'delete' && target) void removeEntry(target)
    else if (id === 'export' && target && target.kind === 'file') {
      void (async () => {
        if (saving.current || mutating.current) return
        mutating.current = true
        setBusy(true)
        try {
          const path = await window.devutils.privateBox.exportToDisk(target.relativePath, sessionId)
          if (path) setError(null)
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Export failed')
        } finally { mutating.current = false; setBusy(false) }
      })()
    } else if (id === 'import') {
      void (async () => {
        if (saving.current || mutating.current) return
        mutating.current = true
        setBusy(true)
        try {
          const dir =
            target?.kind === 'dir' ? target.relativePath : cwd
          const result = await window.devutils.privateBox.importFromDisk(dir, sessionId)
          if (result) await loadList()
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Import failed')
        } finally { mutating.current = false; setBusy(false) }
      })()
    }
  }

  return (
    <div ref={desktopRef} data-box-desktop className="secret-box-desktop relative flex h-full min-h-0 flex-col overflow-hidden bg-mac-bg">
      {recoveryDialog}
      {leaveDialog}
      <NameDialog
        open={!!namePrompt}
        title={
          namePrompt?.kind === 'folder'
            ? uiText('New folder')
            : namePrompt?.kind === 'rename'
              ? uiText('Rename')
              : namePrompt?.kind === 'file'
                ? uiText('New {type} file', { type: namePrompt.type })
                : ''
        }
        initialValue={namePrompt?.initial ?? ''}
        confirmLabel={namePrompt?.kind === 'rename' ? uiText('Rename') : uiText('Create')}
        onCancel={() => setNamePrompt(null)}
        onConfirm={(v) => void handleNameConfirm(v)}
      />

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          opener={menu.opener}
          label={menu.target ? uiText('Actions for {name}', { name: menu.target.name }) : uiText('Folder actions')}
          items={menu.target ? itemMenuItems(menu.target) : emptyMenuItems}
          onSelect={onMenuSelect}
          onClose={() => setMenu(null)}
        />
      )}

      <div data-box-browser hidden={!!doc} className={cn('min-h-0 flex-1 flex-col', doc ? 'hidden' : 'flex')}>
      <header className="flex shrink-0 items-center gap-3 border-b border-mac-separator bg-mac-sidebar/90 px-3 py-2 backdrop-blur-xl">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-mac-accent to-[#5e5ce6] text-[13px] font-semibold text-white shadow-sm">
          {(activeName[0] || 'P').toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold tracking-tight">{activeName}</div>
          <div className="truncate font-mono text-[10px] text-mac-label-tertiary" title={status.rootPath ?? ''}>
            {status.rootPath}
          </div>
        </div>
        <button type="button" className="mac-btn-ghost !text-[12px]" disabled={busy} onClick={() => requestLeave(onCreateNew)}>
          {uiText('New box')}
        </button>
        <button
          type="button"
          className="mac-btn-secondary !text-[12px]"
          disabled={busy}
          onClick={() => requestLeave(onSignOut)}
        >
          <LogOut className="h-3.5 w-3.5" />
          {uiText('Sign out')}
        </button>
      </header>

      <div className="flex shrink-0 items-center gap-2 border-b border-mac-separator bg-mac-surface px-3 py-2">
        <button type="button" className="mac-btn-ghost !px-2 !py-1" onClick={() => goTo('')} title={uiText('Home')}>
          <Home className="h-3.5 w-3.5" />
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-1 py-0.5 text-[12px]">
          <button type="button" className="mac-btn-ghost !px-1.5 !py-0.5 shrink-0" onClick={() => goTo('')}>{uiText('Desktop')}{' '}</button>
          {crumbs.map((c, i) => (
            <span key={`${c}-${i}`} className="flex shrink-0 items-center gap-0.5">
              <ChevronRight className="h-3 w-3 text-mac-label-tertiary" />
              <button
                type="button"
                className="mac-btn-ghost !px-1.5 !py-0.5"
                onClick={() => goTo(crumbs.slice(0, i + 1).join('/'))}
              >
                {c}
              </button>
            </span>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" className="mac-btn-secondary !px-2" disabled={busy} title={uiText('New Text File')} aria-label={uiText('New Text File')} onClick={() => startCreateFile('text')}><FilePlus2 className="h-4 w-4" aria-hidden /></button>
          <button type="button" className="mac-btn-secondary !px-2" disabled={busy} title={uiText('New Folder')} aria-label={uiText('New Folder')} onClick={() => setNamePrompt({ kind: 'folder', initial: 'New Folder' })}><FolderPlus className="h-4 w-4" aria-hidden /></button>
          <button type="button" className="mac-btn-secondary !px-2" disabled={busy} title={uiText('Import file / media…')} aria-label={uiText('Import file / media…')} onClick={() => onMenuSelect('import')}><Upload className="h-4 w-4" aria-hidden /></button>
          <button type="button" className="mac-btn-ghost !px-2" disabled={busy} title={uiText('Refresh')} aria-label={uiText('Refresh')} onClick={() => void loadList()}><RefreshCw className="h-4 w-4" aria-hidden /></button>
        </div>
      </div>

      <div
        className="secret-box-browser relative min-h-0 flex-1 overflow-auto bg-mac-surface p-4 sm:p-5"
        role="group"
        aria-label={uiText('Private Box files')}
        tabIndex={0}
        onClick={() => {
          setSelectedId(null)
          setMenu(null)
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          e.currentTarget.focus({ preventScroll: true })
          setMenu({ x: e.clientX, y: e.clientY, target: null, opener: e.currentTarget })
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return
          e.preventDefault()
          e.stopPropagation()
          const bounds = e.currentTarget.getBoundingClientRect()
          setMenu({ x: bounds.left + 16, y: bounds.top + 16, target: null, opener: e.currentTarget })
        }}
      >
        {entries.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-[13px] text-mac-label-tertiary">
            <div className="mb-3">
              <SecretBoxEntryGlyph entry={{ kind: 'dir' }} />
            </div>
            <p className="font-medium text-mac-label-secondary">{uiText('This folder is empty')}</p>
            <p className="mt-1 text-[11px]">{uiText('Right-click for New File / New Folder')}</p>
          </div>
        ) : (
          <div className="secret-box-entry-grid grid grid-cols-[repeat(auto-fill,minmax(124px,1fr))] content-start gap-3">
            {entries.map((entry) => {
              const isSel = selectedId === entry.id
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-label={entry.name}
                  aria-pressed={isSel}
                  data-box-entry={entry.id}
                  title={entry.name}
                  className={cn(
                    'secret-box-entry flex min-w-0 flex-col items-center gap-2 rounded-mac-xl border px-2 py-3 text-center',
                    isSel
                      ? 'border-mac-accent/40 bg-mac-accent-soft'
                      : 'border-transparent hover:border-mac-separator hover:bg-mac-control'
                  )}
                  onFocus={() => setSelectedId(entry.id)}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedId(entry.id)
                    setMenu(null)
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation()
                    void openEntry(entry)
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setSelectedId(entry.id)
                    e.currentTarget.focus({ preventScroll: true })
                    setMenu({ x: e.clientX, y: e.clientY, target: entry, opener: e.currentTarget })
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return
                    e.preventDefault()
                    e.stopPropagation()
                    setSelectedId(entry.id)
                    const bounds = e.currentTarget.getBoundingClientRect()
                    setMenu({ x: bounds.left, y: bounds.bottom, target: entry, opener: e.currentTarget })
                  }}
                >
                  <div className="flex h-[68px] w-full items-center justify-center"><SecretBoxEntryGlyph entry={entry} selected={isSel} /></div>
                  <span
                    className={cn(
                      'line-clamp-2 w-full break-words px-1 text-[12px] font-medium leading-snug text-mac-label'
                    )}
                  >
                    {entry.name}
                  </span>
                  <span className="text-[11px] text-mac-label-secondary">{uiText(entry.kind === 'dir' ? 'Folder' : getContentKind(entry.type ?? 'text').label)}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>
      </div>

      {doc && (
        <section ref={editorRef} data-box-editor tabIndex={-1} aria-label={uiText('{name} workspace', { name: doc.name })} className="secret-box-editor flex min-h-0 flex-1 flex-col overflow-hidden bg-mac-surface">
          <header className="secret-box-editor-header flex shrink-0 items-center gap-2 border-b border-mac-separator px-3 py-2">
            <button type="button" className="mac-btn-ghost shrink-0 !px-2" onClick={closeEditor} title={uiText('Close')} aria-label={uiText('Back to files')}><ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden /></button>
            <SecretBoxEntryGlyph entry={{ kind: 'file', type: doc.type }} size={32} />
            <button type="button" className="min-w-0 flex-1 rounded-mac px-1.5 py-1 text-start hover:bg-mac-control" aria-label={doc.name} title={doc.relativePath} onClick={() => openedEntry && openEntry(openedEntry)} onContextMenu={event => {
              if (!openedEntry) return
              event.preventDefault()
              event.currentTarget.focus({ preventScroll: true })
              setMenu({ x: event.clientX, y: event.clientY, target: openedEntry, opener: event.currentTarget })
            }} onKeyDown={event => {
              if (!openedEntry || event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
              event.preventDefault()
              event.stopPropagation()
              const bounds = event.currentTarget.getBoundingClientRect()
              setMenu({ x: bounds.left, y: bounds.bottom, target: openedEntry, opener: event.currentTarget })
            }}>
              <div className="truncate text-[13px] font-semibold">
                {doc.name}
                {dirty ? <span className="text-mac-warning"> •</span> : null}
              </div>
              <div className="truncate text-[11px] text-mac-label-secondary">{doc.relativePath}</div>
            </button>
            <span className={cn('secret-box-editor-state text-[11px]', dirty ? 'text-mac-warning' : 'text-mac-label-secondary')}>{uiText(dirty ? 'Unsaved changes' : 'Saved')}</span>
            {isBinaryKind(doc.type) || doc.encoding === 'base64' ? (
              <button
                type="button"
                className="mac-btn-secondary !text-[12px]"
                disabled={busy}
                onClick={() => void exportCurrent()}
              >{uiText('Export…')}{' '}</button>
            ) : (
              <button
                type="button"
                className="mac-btn-primary !text-[12px]"
                disabled={!dirty || busy}
                onClick={() => void save()}
              >
                <Save className="h-3.5 w-3.5" />
                {uiText('Save')}</button>
            )}
            <button type="button" className="mac-btn-ghost shrink-0 !px-2" disabled={busy} aria-label={uiText('Actions for {name}', { name: doc.name })} title={uiText('Actions for {name}', { name: doc.name })} onClick={event => {
              if (!openedEntry) return
              const bounds = event.currentTarget.getBoundingClientRect()
              setMenu({ x: bounds.left, y: bounds.bottom, target: openedEntry, opener: event.currentTarget })
            }}><MoreHorizontal className="h-4 w-4" aria-hidden /></button>
            <button type="button" className="mac-btn-ghost shrink-0 !px-2" disabled={busy} aria-label={uiText('New box')} title={uiText('New box')} onClick={() => requestLeave(onCreateNew)}><Plus className="h-4 w-4" aria-hidden /></button>
            <button type="button" className="mac-btn-ghost shrink-0 !px-2" disabled={busy} aria-label={uiText('Sign out')} title={uiText('Sign out')} onClick={() => requestLeave(onSignOut)}><LogOut className="h-4 w-4" aria-hidden /></button>
          </header>
          <div className="secret-box-editor-body min-h-0 flex-1">
            <TypeFileEditor
              type={doc.type}
              value={draft}
              name={doc.name}
              mimeType={doc.mimeType}
              onExport={() => void exportCurrent()}
              onChange={(v) => {
                if (isBinaryKind(doc.type)) return
                draftRef.current = v
                setDraft(v)
                setDirty(v !== doc.content)
              }}
            />
          </div>
        </section>
      )}

      {(error || busy) && (
        <footer className="shrink-0 border-t border-mac-separator px-3 py-1.5 text-[12px]">
          {error ? (
            <span role="alert" className="text-mac-danger">{uiText(error)}</span>
          ) : (
            <span className="text-mac-label-tertiary">{uiText('Working…')}</span>
          )}
        </footer>
      )}
    </div>
  )
}
