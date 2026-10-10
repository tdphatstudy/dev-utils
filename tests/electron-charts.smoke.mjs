import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join, sep, basename } from 'node:path'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'

const directory = await mkdtemp(join(tmpdir(), 'devfusion-native-charts-'))
const require = createRequire(import.meta.url)
try {
  const preload = join(directory, 'preload.cjs')
  const entry = join(directory, 'fixture.cjs')
  await writeFile(preload, String.raw`
    const { contextBridge, ipcRenderer } = require('electron')
    document.addEventListener('securitypolicyviolation', event => ipcRenderer.send('fixture:csp', {
      directive: event.violatedDirective, uri: event.blockedURI
    }))
    contextBridge.exposeInMainWorld('devutils', {
      platform: async () => process.platform,
      app: {
        onOpenTool: () => () => {}, trayAvailable: async () => true,
        language: async () => ({ language: 'en', resolved: 'en' })
      },
      security: {
        state: async () => ({ idleMinutes: 15, lastLock: null, hasDraft: false }),
        onVaultLocked: () => () => {}
      },
      privateBox: { ensureDefault: async () => ({ id: 'chart-fixture' }) }
    })
  `)
  await writeFile(entry, String.raw`
    const { app, BrowserWindow, ipcMain } = require('electron')
    const { readFile } = require('node:fs/promises')
    const { join } = require('node:path')
    const directory = ${JSON.stringify(directory)}
    const renderer = ${JSON.stringify(resolve('out/renderer/index.html'))}
    const preload = ${JSON.stringify(preload)}
    app.setPath('userData', directory)
    app.setPath('sessionData', directory)
    app.setPath('crashDumps', directory)
    app.on('window-all-closed', () => {})
    const errors = [], external = [], violations = [], crashes = []
    let win, pendingDownload = null, downloads = 0
    const assert = (value, message) => { if (!value) throw new Error(message) }
    const sleep = ms => new Promise(done => setTimeout(done, ms))
    const js = source => win.webContents.executeJavaScript(source)
    const wait = async (source, label) => {
      const until = Date.now() + 15000
      while (Date.now() < until) {
        assert(!crashes.length, 'Chart renderer crashed: ' + JSON.stringify(crashes))
        assert(!errors.length, 'Native chart runtime error: ' + JSON.stringify(errors))
        if (await js(source)) return
        await sleep(30)
      }
      const feedback = await js('[...document.querySelectorAll("[role=alert]")].map(element=>element.textContent).join("; ")')
      throw new Error('Native chart fixture timed out: ' + label + (feedback ? ': ' + feedback : ''))
    }
    const click = async (selector, name) => {
      await wait('[...document.querySelectorAll(' + JSON.stringify(selector + ' button') + ')].some(button=>button.textContent.trim()===' + JSON.stringify(name) + '&&!button.disabled)', name)
      await js('[...document.querySelectorAll(' + JSON.stringify(selector + ' button') + ')].find(button=>button.textContent.trim()===' + JSON.stringify(name) + '&&!button.disabled).click()')
    }
    const health = async () => {
      const runtime = await js('window.__nativeChartErrors || []')
      assert(!runtime.length, 'Unhandled native chart error: ' + JSON.stringify(runtime))
      assert(!errors.length, 'Native chart console error: ' + JSON.stringify(errors))
      assert(!external.length, 'Charts attempted network requests: ' + JSON.stringify(external))
      assert(!violations.length, 'Native file-URL CSP violation: ' + JSON.stringify(violations))
      assert(!crashes.length, 'Native chart renderer crashed: ' + JSON.stringify(crashes))
      assert(await js('!document.querySelector("[role=alert]")'), 'Native chart displayed an error alert')
    }
    const exportedImage = async (selector, key, expectedName) => {
      let timer
      const completion = new Promise((done, reject) => {
        timer = setTimeout(() => reject(new Error('Native ' + key + ' download timed out')), 12000)
        pendingDownload = { done, reject, expectedName }
      })
      let file
      try {
        await click(selector, key)
        file = await completion
      } finally {
        clearTimeout(timer)
        pendingDownload = null
      }
      const bytes = await readFile(file)
      assert(bytes.length > 500, 'Native ' + expectedName + ' download was empty')
      if (expectedName.endsWith('.png')) {
        assert(bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'Native export is not PNG')
        const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20)
        assert(width > 0 && height > 0 && width <= 4096 && height <= 4096 && width * height <= 8 * 1024 * 1024, 'Native PNG dimensions exceeded limits')
        const decoded = await js('(async()=>{const image=new Image();image.src=' + JSON.stringify('data:image/png;base64,' + bytes.toString('base64')) + ';await image.decode();return [image.naturalWidth,image.naturalHeight]})()')
        assert(decoded[0] === width && decoded[1] === height, 'Native PNG could not decode')
      } else {
        const decoded = await js('(async()=>{const source=' + JSON.stringify(bytes.toString('utf8')) + ';const doc=new DOMParser().parseFromString(source,"image/svg+xml");const svg=doc.documentElement;if(svg.localName!=="svg"||doc.querySelector("parsererror"))throw new Error("Invalid SVG");if(doc.querySelector("script,foreignObject,image,iframe,object,embed,a"))throw new Error("Active SVG element");for(const element of doc.querySelectorAll("*")){for(const attribute of element.attributes){if(/^on/i.test(attribute.name)||(attribute.localName==="href"&&!attribute.value.startsWith("#")))throw new Error("Active SVG attribute")}}const url=URL.createObjectURL(new Blob([source],{type:"image/svg+xml"}));try{const image=new Image();image.src=url;await image.decode();return [image.naturalWidth,image.naturalHeight]}finally{URL.revokeObjectURL(url)}})()')
        assert(decoded.every(value => value > 0 && value <= 8192), 'Native SVG could not decode or exceeded limits')
      }
      await health()
    }
    ipcMain.on('fixture:csp', (_event, violation) => violations.push(violation))
    app.whenReady().then(async () => {
      try {
        win = new BrowserWindow({
          show: false, width: 1180, height: 800,
          webPreferences: { preload, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, backgroundThrottling: false }
        })
        const preferences = win.webContents.getLastWebPreferences()
        assert(preferences.sandbox && preferences.contextIsolation && preferences.webSecurity && !preferences.nodeIntegration, 'Native smoke weakened renderer isolation')
        win.webContents.on('console-message', (event, level, message) => {
          if (event.level === 'error' || level === 3) errors.push(event.message || message)
        })
        win.webContents.on('preload-error', (_event, _path, error) => errors.push(error.message))
        win.webContents.on('render-process-gone', (_event, details) => crashes.push(details))
        win.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
        win.webContents.session.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
          const network = /^(https?|wss?|ftp):/i.test(details.url)
          if (network) external.push(details.url)
          callback({ cancel: network })
        })
        win.webContents.session.on('will-download', (_event, item) => {
          const request = pendingDownload
          if (!request) { item.cancel(); errors.push('Unexpected chart download'); return }
          pendingDownload = null
          if (item.getFilename() !== request.expectedName || !item.getURL().startsWith('blob:')) {
            item.cancel(); request.reject(new Error('Unexpected native download name or source')); return
          }
          const target = join(directory, ++downloads + '-' + request.expectedName)
          item.setSavePath(target)
          item.once('done', (_doneEvent, state) => state === 'completed' ? request.done(target) : request.reject(new Error('Native download failed: ' + state)))
        })
        await win.loadFile(renderer, { hash: '/tool/chart.data' })
        assert(win.webContents.getURL().startsWith('file://'), 'Native chart smoke did not use a file URL')
        await js('window.__nativeChartErrors=[];window.addEventListener("error",event=>window.__nativeChartErrors.push(event.message));window.addEventListener("unhandledrejection",event=>window.__nativeChartErrors.push(String(event.reason)));localStorage.setItem("devutils-app",JSON.stringify({state:{language:"en",theme:"light",launchMode:"home",sidebarCollapsed:false},version:0}))')
        await wait('!!document.querySelector("[data-chart-studio]")', 'Chart Studio mount')
        await click('[data-chart-studio]', 'Load chart example')
        await click('[data-chart-studio]', 'Draw chart')
        await wait('[...document.querySelectorAll("[data-chart-studio] button")].some(button=>button.textContent.trim()==="Export SVG"&&!button.disabled)', 'Native chart draw')
        const pixels = await js('(()=>{const canvas=[...document.querySelectorAll("[data-chart-canvas] canvas")].sort((a,b)=>b.width*b.height-a.width*a.height)[0];if(!canvas||!canvas.width||!canvas.height)return 0;const rgba=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;const colors=new Set();for(let i=0;i<rgba.length;i+=16){if(rgba[i+3]>0)colors.add(rgba[i]+","+rgba[i+1]+","+rgba[i+2])}return colors.size})()')
        assert(pixels >= 8, 'Native chart canvas was blank')
        await exportedImage('[data-chart-studio]', 'Export SVG', 'chart.svg')
        await exportedImage('[data-chart-studio]', 'Export PNG', 'chart.png')
        console.log('PASS native Electron file-URL chart canvas, SVG/PNG downloads and image decoding')
        await js('location.hash="/tool/chart.diagrams"')
        await wait('!!document.querySelector("[role=dialog]") || !!document.querySelector("[data-diagram-studio]")', 'Diagram navigation or unsaved guard')
        if (await js('!!document.querySelector("[role=dialog]")')) await click('[role=dialog]', 'Discard changes')
        await wait('!!document.querySelector("[data-diagram-canvas]")', 'Diagram canvas mount')
        await click('[data-diagram-studio]', 'Load diagram example')
        await wait('document.querySelectorAll("[data-diagram-node]").length >= 5', 'Editable native diagram shapes')
        await exportedImage('[data-diagram-studio]', 'Export SVG', 'diagram.svg')
        await exportedImage('[data-diagram-studio]', 'Export PNG', 'diagram.png')
        console.log('PASS native Electron file-URL editable diagram canvas with SVG/PNG downloads and image decoding')
        await click('[data-diagram-studio]', 'Mermaid source')
        await wait('!!document.querySelector("[data-diagram-studio] .cm-content")', 'Advanced Mermaid editor mount')
        for (const kind of ['flowchart', 'sequence']) {
          await js('(()=>{const select=document.querySelector("[data-mermaid-editor] select");select.value=' + JSON.stringify(kind) + ';select.dispatchEvent(new Event("change",{bubbles:true}))})()')
          await wait('document.querySelector("[data-mermaid-editor] select").value===' + JSON.stringify(kind), kind + ' type selection')
          await click('[data-mermaid-editor]', 'Load diagram example')
          await click('[data-mermaid-editor]', 'Draw diagram')
          await wait('(()=>{const image=document.querySelector("[data-diagram-image]");return !!image&&image.src.startsWith("blob:")&&image.complete&&image.naturalWidth>0&&image.naturalHeight>0&&[...document.querySelectorAll("[data-diagram-studio] button")].some(button=>button.textContent.trim()==="Export SVG"&&!button.disabled)})()', kind + ' blob image')
          await exportedImage('[data-mermaid-editor]', 'Export SVG', 'diagram.svg')
          await exportedImage('[data-mermaid-editor]', 'Export PNG', 'diagram.png')
          console.log('PASS native Electron file-URL ' + kind + ' diagram, blob preview, SVG/PNG downloads and image decoding')
        }
        await health()
        assert(downloads === 8, 'Native chart smoke missed image downloads')
        console.log('PASS native chart renderer isolation, no network/CSP/runtime errors, fixture-only profile and downloads')
        win.destroy()
        app.exit(0)
      } catch (error) {
        console.error(error)
        if (win && !win.isDestroyed()) win.destroy()
        app.exit(1)
      }
    })
  `)
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  const result = await new Promise((done, reject) => {
    const child = spawn(require('electron'), [entry], { windowsHide: true, env, stdio: ['ignore', 'pipe', 'pipe'] })
    child.stdout.on('data', data => process.stdout.write(data))
    child.stderr.on('data', data => process.stderr.write(data))
    const deadline = setTimeout(() => { child.kill(); reject(new Error('Native chart smoke exceeded 90 seconds')) }, 90000)
    child.on('error', error => { clearTimeout(deadline); reject(error) })
    child.on('exit', code => { clearTimeout(deadline); done(code) })
  })
  if (result !== 0) throw new Error('Native chart smoke failed: ' + result)
} finally {
  const target = resolve(directory), temporary = resolve(tmpdir())
  if (!target.startsWith(temporary + sep) || !basename(target).startsWith('devfusion-native-charts-')) throw new Error('Refusing cleanup outside the fixture directory')
  await rm(target, { recursive: true, force: true })
}
