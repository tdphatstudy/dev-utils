import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolve } from 'node:path'
const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (...args: any[]) => any>(), trusted: vi.fn(), saveDialog: vi.fn(), write: vi.fn(),
  fromWebContents: vi.fn(), win: { isDestroyed: vi.fn(() => false) }
}))
vi.mock('electron', () => ({
  ipcMain: { handle: (name: string, handler: (...args: any[]) => any) => mocks.handlers.set(name, handler) },
  BrowserWindow: { fromWebContents: mocks.fromWebContents }, dialog: { showSaveDialog: mocks.saveDialog }
}))
vi.mock('./ipc-trust', () => ({ assertTrustedIpc: mocks.trusted }))
vi.mock('./secret-box/atomic-write', () => ({ atomicWriteFile: mocks.write }))
import { diagramExampleDocument, serializeDiagramDocument } from '@shared/chart-diagrams/document'
import { registerChartProjectIpc } from './chart-project-ipc'

const payload = (): { kind: 'diagram'; content: string } => ({ kind: 'diagram', content: serializeDiagramDocument(diagramExampleDocument()) })
const selectedPath = resolve('selected', 'diagram.json')
const event = (id = 1): { sender: { id: number; isDestroyed: ReturnType<typeof vi.fn> } } => ({ sender: { id, isDestroyed: vi.fn(() => false) } })
const save = (owner: ReturnType<typeof event>, input: unknown): Promise<boolean> => mocks.handlers.get('charts:saveProject')!(owner, input)

beforeEach(() => {
  mocks.handlers.clear()
  mocks.trusted.mockReset()
  mocks.win.isDestroyed.mockReset().mockReturnValue(false)
  mocks.fromWebContents.mockReset().mockReturnValue(mocks.win)
  mocks.saveDialog.mockReset().mockResolvedValue({ canceled: false, filePath: selectedPath })
  mocks.write.mockReset().mockResolvedValue(undefined)
  registerChartProjectIpc(message => `translated:${message}`)
})

describe('confirmed native chart project save', () => {
  it('returns true only after the selected native file finishes writing', async () => {
    const request = payload()
    let complete!: () => void
    mocks.write.mockImplementation(() => new Promise<void>(resolve => { complete = resolve }))
    let returned = false
    const result = save(event(), request).then(value => { returned = true; return value })
    await vi.waitFor(() => expect(mocks.write).toHaveBeenCalledOnce())
    expect(returned).toBe(false)
    expect(mocks.write).toHaveBeenCalledWith(selectedPath, request.content, 'utf8', 0o600, expect.any(Function))
    expect(mocks.saveDialog).toHaveBeenCalledWith(mocks.win, expect.objectContaining({
      title: 'translated:Save diagram project', defaultPath: 'Untitled.diagram.json',
      filters: [{ name: 'translated:Diagram project', extensions: ['json'] }]
    }))
    complete()
    await expect(result).resolves.toBe(true)
  })

  it('returns false on cancellation or no selected file and never writes', async () => {
    mocks.saveDialog.mockResolvedValueOnce({ canceled: true, filePath: selectedPath })
    await expect(save(event(), payload())).resolves.toBe(false)
    mocks.saveDialog.mockResolvedValueOnce({ canceled: false })
    await expect(save(event(), payload())).resolves.toBe(false)
    expect(mocks.write).not.toHaveBeenCalled()
  })

  it('checks sender and payload before displaying any dialog', async () => {
    mocks.trusted.mockImplementationOnce(() => { throw new Error('Untrusted') })
    await expect(save(event(), payload())).rejects.toThrow('Untrusted')
    await expect(save(event(), { ...payload(), path: 'C:\\arbitrary.json' })).rejects.toThrow('Invalid chart project save request')
    await expect(save(event(), { kind: 'diagram', content: '{}' })).rejects.toThrow('missing')
    expect(mocks.saveDialog).not.toHaveBeenCalled()
    expect(mocks.write).not.toHaveBeenCalled()
  })

  it('refuses a destroyed window and rechecks ownership after the native dialog', async () => {
    const owner = event()
    mocks.win.isDestroyed.mockReturnValueOnce(true)
    await expect(save(owner, payload())).rejects.toThrow('closed before saving')
    expect(mocks.saveDialog).not.toHaveBeenCalled()
    mocks.saveDialog.mockImplementationOnce(async () => {
      owner.sender.isDestroyed.mockReturnValue(true)
      return { canceled: false, filePath: selectedPath }
    })
    await expect(save(owner, payload())).rejects.toThrow('closed before saving')
    expect(mocks.write).not.toHaveBeenCalled()
  })

  it('rejects stale sender trust after the dialog and in the atomic commit callback', async () => {
    mocks.trusted.mockImplementationOnce(() => undefined).mockImplementationOnce(() => { throw new Error('Stale sender') })
    await expect(save(event(), payload())).rejects.toThrow('Stale sender')
    expect(mocks.write).not.toHaveBeenCalled()
    mocks.trusted.mockReset()
    mocks.write.mockImplementationOnce(async (_path, _text, _encoding, _mode, beforeCommit) => {
      mocks.trusted.mockImplementationOnce(() => { throw new Error('Stale at commit') })
      beforeCommit()
    })
    await expect(save(event(), payload())).rejects.toThrow('Stale at commit')
  })

  it('rejects overlapping save dialogs and releases admission after failures', async () => {
    let complete!: (value: unknown) => void
    mocks.saveDialog.mockImplementationOnce(() => new Promise(resolve => { complete = resolve }))
    const first = save(event(), payload())
    await expect(save(event(), payload())).rejects.toThrow('already running')
    complete({ canceled: true })
    await expect(first).resolves.toBe(false)
    mocks.write.mockRejectedValueOnce(new Error('Disk full'))
    await expect(save(event(), payload())).rejects.toThrow('Disk full')
    await expect(save(event(), payload())).resolves.toBe(true)
  })

  it('snapshots content before the dialog and rejects impossible returned paths', async () => {
    const request = payload()
    const content = request.content
    mocks.saveDialog.mockImplementationOnce(async () => {
      request.content = 'changed while dialog open'
      return { canceled: false, filePath: selectedPath }
    })
    await expect(save(event(), request)).resolves.toBe(true)
    expect(mocks.write.mock.calls[0][1]).toBe(content)
    mocks.write.mockClear()
    for (const filePath of ['relative.json', 'C:\\invalid\u0000.json']) {
      mocks.saveDialog.mockResolvedValueOnce({ canceled: false, filePath })
      await expect(save(event(), payload())).rejects.toThrow('Invalid project save path')
    }
    expect(mocks.write).not.toHaveBeenCalled()
  })
})
