import { describe, expect, it } from 'vitest'
import {
  ChartDiagramError,
  DIAGRAM_EXAMPLES,
  DIAGRAM_KINDS,
  MAX_DIAGRAM_SOURCE_LENGTH,
  validateDiagramSource,
  type DiagramKind
} from './index'

describe('developer diagram admission', () => {
  it.each(DIAGRAM_KINDS)('accepts the built-in %s example', (kind) => {
    expect(validateDiagramSource(DIAGRAM_EXAMPLES[kind], kind)).toBe(DIAGRAM_EXAMPLES[kind])
  })

  it('normalizes BOM, line endings and outer whitespace without changing labels', () => {
    expect(validateDiagramSource('\uFEFF\r\nflowchart LR\r\nA["O(1), x < y; query? #42"] --> B["Tiếng Việt / 日本語"]\r\n', 'flowchart'))
      .toBe('flowchart LR\nA["O(1), x < y; query? #42"] --> B["Tiếng Việt / 日本語"]')
  })

  it('ignores ordinary comments for header and complexity counting', () => {
    const source = '%% explanatory comment\nflowchart TB\nA --> B\n' + '%% click and style are comments\n'.repeat(100)
    expect(validateDiagramSource(source, 'flowchart')).toBe(source.trim())
    expect(validateDiagramSource('flowchart LR\nA["style; click; 2 & 3"] --> B', 'flowchart')).toContain('style; click')
    expect(validateDiagramSource('flowchart LR\nA[Build & test] --> B{Ready & healthy?}', 'flowchart')).toContain('Build & test')
    expect(validateDiagramSource('flowchart LR\naccTitle: API flow\naccDescr: A sample API lifecycle\nA --> B', 'flowchart')).toContain('accDescr')
  })

  it.each([
    '%%{init: {"securityLevel":"loose"}}%%\nflowchart LR\nA --> B',
    '%% { init: {"theme":"dark"} } %%\nflowchart LR\nA --> B',
    '---\nconfig:\n  securityLevel: loose\n---\nflowchart LR\nA --> B',
    '%% normal comment\n---\nconfig:\n  themeCSS: malicious\n---\nflowchart LR\nA --> B',
    'flowchart LR\nA --> B\nclick A "https://example.com"',
    'flowchart LR; A --> B; style A fill:red',
    'flowchart LR\nA --> B\nclassDef custom fill:red',
    'flowchart LR\nA --> B\nlinkStyle 0 stroke:red',
    'flowchart LR\nA:::custom --> B',
    'flowchart LR\nA@{img: "https://example.com/a.png"}',
    'flowchart LR\nA[fa:fa-user] --> B',
    'flowchart LR\nA["fa:fa-user"] --> B',
    'flowchart LR\nA["<img src=https://example.com>"] --> B',
    'flowchart LR\nA["<script>alert(1)</script>"] --> B',
    'flowchart LR\nA["data:text/html,payload"] --> B',
    'flowchart LR\nA["$$x^2$$"] --> B',
    'flowchart LR\nA & B --> C & D',
    'flowchart LR\nA\u0000 --> B'
  ])('refuses executable, remote, custom configuration or unbounded shorthand: %s', (source) => {
    expect(() => validateDiagramSource(source, 'flowchart')).toThrow(ChartDiagramError)
  })

  it.each([
    ['flowchart', 'sequenceDiagram\nA->>B: hello'],
    ['sequence', 'flowchart LR\nA-->B'],
    ['flowchart', 'flowchart BTinvalid\nA-->B'],
    ['state', 'stateDiagram-v20\n[*]-->Ready'],
    ['class', 'pie\n"A": 1'],
    ['gantt', 'xychart-beta\nline [1,2]']
  ] as [DiagramKind, string][])('refuses mismatched %s headers', (kind, source) => {
    expect(() => validateDiagramSource(source, kind)).toThrow('selected type')
  })

  it('refuses empty, non-string and unknown-kind input', () => {
    expect(() => validateDiagramSource(' \n ', 'er')).toThrow('Enter diagram source')
    expect(() => validateDiagramSource(null as unknown as string, 'flowchart')).toThrow(ChartDiagramError)
    expect(() => validateDiagramSource('flowchart LR', 'unknown' as DiagramKind)).toThrow('supported diagram')
  })

  it('bounds input before allocating parser or layout work', () => {
    expect(() => validateDiagramSource('flowchart LR\n' + 'x'.repeat(MAX_DIAGRAM_SOURCE_LENGTH), 'flowchart')).toThrow('16 KiB')
    expect(() => validateDiagramSource('flowchart LR\n' + '\n'.repeat(200) + 'A-->B', 'flowchart')).toThrow('200 lines')
    expect(() => validateDiagramSource('flowchart LR\n' + Array.from({ length: 151 }, (_, i) => `N${i}-->N${i + 1}`).join(';'), 'flowchart')).toThrow('150 statements')
    expect(() => validateDiagramSource('flowchart LR\nA' + '-->A'.repeat(151), 'flowchart')).toThrow('150 statements')
    expect(() => validateDiagramSource('flowchart LR\n' + 'subgraph Nested\n'.repeat(21) + 'A-->B\n' + 'end\n'.repeat(21), 'flowchart')).toThrow('20 levels')
    expect(validateDiagramSource('flowchart LR\n' + Array.from({ length: 150 }, (_, i) => `N${i}`).join('\n'), 'flowchart')).toContain('N149')
  })

  it('enforces the same UTF-8 byte limit for source import and source export', () => {
    const header = 'flowchart LR\nA["😀 Tiếng Việt 日本語 العربية"] --> B\n%% '
    const remaining = MAX_DIAGRAM_SOURCE_LENGTH - new TextEncoder().encode(header).byteLength
    const source = header + '界'.repeat(Math.floor(remaining / 3)) + 'x'.repeat(remaining % 3)
    expect(source.length).toBeLessThan(MAX_DIAGRAM_SOURCE_LENGTH)
    expect(new TextEncoder().encode(source).byteLength).toBe(MAX_DIAGRAM_SOURCE_LENGTH)
    const exported = validateDiagramSource(source, 'flowchart')
    expect(validateDiagramSource(exported, 'flowchart')).toBe(exported)
    expect(() => validateDiagramSource(source + 'x', 'flowchart')).toThrow('16 KiB')
    expect(() => validateDiagramSource('flowchart LR\n%% ' + '界'.repeat(5500), 'flowchart')).toThrow('16 KiB')
  })

  it.each(['\uD800', '\uDC00', '\uFFFE', '\uFFFF'])('rejects Unicode scalar %j that cannot form valid SVG text', (value) => {
    expect(() => validateDiagramSource(`flowchart LR\nA["${value}"] --> B`, 'flowchart')).toThrow('unsupported control characters')
    expect(() => validateDiagramSource(`flowchart LR\n%% ${value}\nA --> B`, 'flowchart')).toThrow('unsupported control characters')
  })
})
