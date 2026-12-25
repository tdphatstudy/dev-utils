import { useId } from 'react'
import type { DirEntry, DocType } from '@shared/secret-box/types'
import './secret-box-entry-glyph.css'

interface Props {
  entry: Pick<DirEntry, 'kind' | 'type'>
  size?: 32 | 48 | 56
  selected?: boolean
  className?: string
}

const TYPE_MARKS: Record<DocType, string> = {
  text: 'TXT',
  markdown: 'MD',
  json: 'JSON',
  'keep-note': '',
  image: 'IMG',
  video: 'VID',
  audio: 'AUD',
  binary: 'BIN'
}

function DocumentSymbol({ type }: { type: DocType }): JSX.Element {
  if (type === 'json') {
    return (
      <g>
        <path d="M25 21h-1.5c-1.4 0-2.2.9-2.2 2.3v3.2c0 1.2-.6 1.9-1.8 2.1 1.2.2 1.8.9 1.8 2.1v3.2c0 1.4.8 2.3 2.2 2.3H25M39 21h1.5c1.4 0 2.2.9 2.2 2.3v3.2c0 1.2.6 1.9 1.8 2.1-1.2.2-1.8.9-1.8 2.1v3.2c0 1.4-.8 2.3-2.2 2.3H39" />
        <circle cx="28.5" cy="28.7" r=".8" fill="currentColor" stroke="none" />
        <circle cx="35.5" cy="28.7" r=".8" fill="currentColor" stroke="none" />
      </g>
    )
  }
  if (type === 'markdown') {
    return (
      <g>
        <path d="M20.5 35V22l5.2 6.5L31 22v13M39.5 22v13m-4-4 4 4 4-4" />
      </g>
    )
  }
  if (type === 'keep-note') {
    return (
      <g>
        <rect x="20" y="21" width="7" height="7" rx="1.5" />
        <path d="m22 24.5 1.2 1.2 2-2.4M31 24.5h12M20 33h23M20 38h16" />
      </g>
    )
  }
  if (type === 'image') {
    return (
      <g>
        <rect x="20" y="20" width="24" height="18" rx="2.5" />
        <circle cx="37.5" cy="25.5" r="2" />
        <path d="m21 35 7-7 6 6 3-3 6 6" />
      </g>
    )
  }
  if (type === 'video') {
    return (
      <g>
        <rect x="20" y="20" width="24" height="18" rx="3" />
        <path d="m29 24.5 8 4.5-8 4.5z" fill="currentColor" stroke="none" />
      </g>
    )
  }
  if (type === 'audio') {
    return <path d="M21 26v6M26.5 22v14M32 19v20M37.5 23v12M43 26v6" />
  }
  if (type === 'binary') {
    return (
      <g>
        <path d="M25 21h-4v16h4M39 21h4v16h-4M29 25h6M29 29h6M29 33h6" />
      </g>
    )
  }
  return <path d="M21 22h22M21 27h22M21 32h22M21 37h15" />
}

export function SecretBoxEntryGlyph({ entry, size = 56, selected = false, className }: Props): JSX.Element {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const folder = entry.kind === 'dir'
  const type = entry.type ?? 'text'
  const gradientId = `secret-box-entry-${uid}`
  return (
    <svg
      className={`secret-box-entry-glyph${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      data-kind={folder ? 'folder' : type}
      data-size={size}
      data-selected={selected ? 'true' : undefined}
    >
      <defs>
        <linearGradient id={gradientId} x1="32" y1={folder ? '21' : '5'} x2="32" y2="57" gradientUnits="userSpaceOnUse">
          <stop className={folder ? 'sb-entry-folder-top' : 'sb-entry-page-top'} />
          <stop offset="1" className={folder ? 'sb-entry-folder-bottom' : 'sb-entry-page-bottom'} />
        </linearGradient>
      </defs>
      {folder ? (
        <g>
          <ellipse className="sb-entry-shadow" cx="32" cy="56" rx="24" ry="2" />
          <path className="sb-entry-folder-back" d="M5 20v-4a5 5 0 0 1 5-5h13.5c1.5 0 2.8.7 3.7 1.8l3.4 4.4c.8 1 2.1 1.7 3.4 1.7H54a5 5 0 0 1 5 5v23H5z" />
          <path className="sb-entry-folder-paper" d="M10 20h44a2 2 0 0 1 2 2v9H8v-9a2 2 0 0 1 2-2z" />
          <path d="M8 24h48a5 5 0 0 1 5 5l-2.4 21a5 5 0 0 1-5 4.4H10.4a5 5 0 0 1-5-4.4L3 29a5 5 0 0 1 5-5z" fill={`url(#${gradientId})`} />
          <path className="sb-entry-folder-edge" d="M8.5 25h47a3.5 3.5 0 0 1 3.5 3.5M8 50.5a3 3 0 0 0 3 2h42a3 3 0 0 0 3-2" />
        </g>
      ) : (
        <g>
          <ellipse className="sb-entry-shadow" cx="32" cy="59" rx="16" ry="1.5" />
          <path className="sb-entry-page" d="M19 5h18l11 11v39a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" fill={`url(#${gradientId})`} />
          <path className="sb-entry-fold" d="M37 5v8a3 3 0 0 0 3 3h8z" />
          <path className="sb-entry-fold-edge" d="M37 6v7a3 3 0 0 0 3 3h7" />
          <g className="sb-entry-document-symbol" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <DocumentSymbol type={type} />
          </g>
          {TYPE_MARKS[type] && (
            <g className="sb-entry-type-mark">
              <rect x="20" y="44" width="24" height="9" rx="2.5" />
              <text x="32" y="50.7" textAnchor="middle">{TYPE_MARKS[type]}</text>
            </g>
          )}
        </g>
      )}
    </svg>
  )
}
