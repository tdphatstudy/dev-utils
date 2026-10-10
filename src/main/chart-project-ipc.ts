import { BrowserWindow, dialog, ipcMain } from 'electron'
import { isAbsolute } from 'node:path'
import { validateChartProjectSaveRequest } from '@shared/chart/project-save'
import { assertTrustedIpc } from './ipc-trust'
import { atomicWriteFile } from './secret-box/atomic-write'

export function registerChartProjectIpc(t: (message: string) => string = message => message): void {
  const saving = new Set<number>()
  ipcMain.handle('charts:saveProject', async (event, payload: unknown): Promise<boolean> => {
    assertTrustedIpc(event)
    const request = validateChartProjectSaveRequest(payload)
    const owner = event.sender.id
    if (saving.has(owner)) throw new Error('A chart project save is already running. Wait for completion.')
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed() || event.sender.isDestroyed()) throw new Error('The project window closed before saving.')
    saving.add(owner)
    try {
      const result = await dialog.showSaveDialog(win, {
        title: t(request.kind === 'diagram' ? 'Save diagram project' : 'Save chart project'),
        defaultPath: request.kind === 'diagram' ? 'Untitled.diagram.json' : 'Untitled.chart.json',
        filters: [{ name: t(request.kind === 'diagram' ? 'Diagram project' : 'Chart project'), extensions: ['json'] }],
        properties: ['showOverwriteConfirmation', 'createDirectory']
      })
      if (result.canceled || !result.filePath) return false
      const checkWindow = (): void => {
        if (win.isDestroyed() || event.sender.isDestroyed()) throw new Error('The project window closed before saving.')
        assertTrustedIpc(event)
      }
      checkWindow()
      // Only a path selected in the native dialog reaches filesystem access.
      if (!isAbsolute(result.filePath) || result.filePath.length > 4096 || /[\u0000-\u001F]/.test(result.filePath)) {
        throw new Error('Invalid project save path.')
      }
      await atomicWriteFile(result.filePath, request.content, 'utf8', 0o600, checkWindow)
      return true
    } finally { saving.delete(owner) }
  })
}
