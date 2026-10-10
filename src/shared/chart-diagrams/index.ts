export const DIAGRAM_KINDS = ['flowchart', 'sequence', 'class', 'er', 'state', 'gantt'] as const
export type DiagramKind = typeof DIAGRAM_KINDS[number]

export const MAX_DIAGRAM_SOURCE_LENGTH = 16 * 1024
export const MAX_DIAGRAM_LINES = 200
export const MAX_DIAGRAM_STATEMENTS = 150
export const MAX_DIAGRAM_DEPTH = 20

const HEADERS: Record<DiagramKind, RegExp> = {
  flowchart: /^(?:flowchart|graph)\s+(?:TB|TD|BT|LR|RL)(?=\s|;|$)/,
  sequence: /^sequenceDiagram(?=\s|;|$)/,
  class: /^classDiagram(?=\s|;|$)/,
  er: /^erDiagram(?=\s|;|$)/,
  state: /^stateDiagram(?:-v2)?(?=\s|;|$)/,
  gantt: /^gantt(?=\s|;|$)/
}

export class ChartDiagramError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ChartDiagramError'
  }
}

function maskQuotedText(source: string): string {
  let result = ''
  let quoted = false
  for (let index = 0; index < source.length; index++) {
    const character = source[index]
    if (character === '"') {
      quoted = !quoted
      result += ' '
    } else if (quoted) {
      if (character === '\\' && index + 1 < source.length) {
        result += '  '
        index++
      } else result += character === '\n' ? '\n' : ' '
    } else if (character === '%' && source[index + 1] === '%') {
      const end = source.indexOf('\n', index)
      if (end === -1) break
      result += '\n'
      index = end
    } else result += character
  }
  return result
}

function maskFlowchartLabels(source: string): string {
  let result = ''
  const closes: string[] = []
  for (const character of source) {
    const opening = '[({'.indexOf(character)
    if (opening >= 0) {
      closes.push('])}'[opening])
      result += character
    } else if (closes.length && character === closes.at(-1)) {
      closes.pop()
      result += character
    } else result += closes.length && character !== '\n' ? ' ' : character
  }
  return result
}

export function validateDiagramSource(source: string, kind: DiagramKind): string {
  if (!DIAGRAM_KINDS.includes(kind)) throw new ChartDiagramError('Choose a supported diagram type.')
  if (typeof source !== 'string' || source.length > MAX_DIAGRAM_SOURCE_LENGTH
    || new TextEncoder().encode(source).byteLength > MAX_DIAGRAM_SOURCE_LENGTH) {
    throw new ChartDiagramError('Diagram source exceeds 16 KiB. Split it into smaller diagrams.')
  }
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim()
  if (!normalized) throw new ChartDiagramError('Enter diagram source before rendering.')
  if (normalized.split('\n').length > MAX_DIAGRAM_LINES) {
    throw new ChartDiagramError('Diagram source exceeds 200 lines. Split it into smaller diagrams.')
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uD800-\uDFFF\uFFFE\uFFFF]/u.test(source)) {
    throw new ChartDiagramError('Diagram source contains unsupported control characters.')
  }
  if (/%%\s*\{|^\s*---\s*$/m.test(normalized)) {
    throw new ChartDiagramError('Diagram configuration directives are not supported.')
  }
  if (/<\s*\/?\s*(?:script|style|iframe|object|embed|img|image|svg|foreignObject|link|a)\b/i.test(normalized)
    || /(?:javascript|vbscript|data|file):/i.test(normalized)
    || /\$\$/.test(normalized)) {
    throw new ChartDiagramError('Embedded markup, resources and math extensions are not supported.')
  }
  const syntax = maskQuotedText(normalized)
  const statementsSyntax = kind === 'flowchart' ? maskFlowchartLabels(syntax) : syntax
  const firstStatement = syntax.trimStart()
  if (!HEADERS[kind].test(firstStatement)) {
    throw new ChartDiagramError('Diagram source does not match the selected type.')
  }
  if (/(?:^|[;\n])\s*(?:click|link|links|callback|style|classDef|linkStyle|cssClass)\b/i.test(statementsSyntax)
    || /@\s*\{|\b(?:icon|image):/i.test(syntax)
    || /\b(?:fa|fab|fas|far):fa-/i.test(normalized)
    || /:::/.test(statementsSyntax)) {
    throw new ChartDiagramError('Links, custom styles, icons and images are not supported.')
  }
  if (kind === 'flowchart' && /&/.test(statementsSyntax)) {
    throw new ChartDiagramError('Write each flowchart connection on its own line.')
  }
  const statements = statementsSyntax.split(/[;\n]/).filter((statement) => statement.trim()).length - 1
  const edges = statementsSyntax.match(/(?:-->|---|-\.->|==>|~~>|->>|-->>|-->|->|\|\|--|}\|--)/g)?.length ?? 0
  if (statements > MAX_DIAGRAM_STATEMENTS || edges > MAX_DIAGRAM_STATEMENTS) {
    throw new ChartDiagramError('Diagram exceeds 150 statements or connections. Simplify the diagram.')
  }
  let depth = 0
  for (const statement of syntax.split(/[;\n]/)) {
    if (/^\s*(?:subgraph|loop|alt|opt|par|critical|break|rect)\b/.test(statement)
      || /\{\s*$/.test(statement)) {
      if (++depth > MAX_DIAGRAM_DEPTH) throw new ChartDiagramError('Diagram nesting exceeds 20 levels. Simplify the diagram.')
    }
    if (/^\s*end\b/.test(statement) || /^\s*}/.test(statement)) depth = Math.max(0, depth - 1)
  }
  return normalized
}

export const DIAGRAM_EXAMPLES: Record<DiagramKind, string> = {
  flowchart: `flowchart TB
  Client[Client] --> API[API service]
  API --> Valid{Valid request?}
  Valid -->|Yes| Database[(Database)]
  Valid -->|No| Error[Validation error]
  Database --> Response[JSON response]`,
  sequence: `sequenceDiagram
  participant Client
  participant API
  participant Database
  Client->>API: GET /users
  API->>Database: Fetch users
  Database-->>API: User records
  API-->>Client: 200 JSON response`,
  class: `classDiagram
  class User {
    +String id
    +String email
  }
  class UserRepository {
    +findById(id) User
    +save(user)
  }
  UserRepository --> User : returns`,
  er: `erDiagram
  USER ||--o{ ORDER : places
  ORDER ||--|{ ORDER_ITEM : contains
  PRODUCT ||--o{ ORDER_ITEM : appears_in
  USER {
    string id PK
    string email
  }
  ORDER {
    string id PK
    string user_id FK
  }
  PRODUCT {
    string id PK
    string name
  }
  ORDER_ITEM {
    string order_id FK
    string product_id FK
    int quantity
  }`,
  state: `stateDiagram-v2
  [*] --> Idle
  Idle --> Loading : Fetch
  Loading --> Ready : Success
  Loading --> Failed : Error
  Failed --> Loading : Retry
  Ready --> Idle : Reset`,
  gantt: `gantt
  title Release plan
  dateFormat YYYY-MM-DD
  axisFormat %m-%d
  section Development
  Implementation :dev, 2026-10-12, 5d
  Code review :review, after dev, 2d
  section Verification
  Integration tests :tests, after review, 3d
  Release :milestone, after tests, 0d`
}

export * from './document'
