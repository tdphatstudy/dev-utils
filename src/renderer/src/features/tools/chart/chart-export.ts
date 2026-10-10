const MAX_EXPORT_PIXELS = 8 * 1024 * 1024

export function downloadChartBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadChartText(text: string, name: string, type: string): void {
  downloadChartBlob(new Blob([text], { type }), name)
}

export async function chartPng(svg: string, width: number, height: number, background = 'transparent'): Promise<Blob> {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 4096 || height > 4096 || width * height > MAX_EXPORT_PIXELS) throw new Error('Invalid image size')
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  const image = new Image()
  let timer: ReturnType<typeof setTimeout> | undefined
  const canvas = document.createElement('canvas')
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Image decode failed'))
      timer = setTimeout(() => reject(new Error('Image decode timed out')), 5000)
      image.src = url
    })
    if (timer) clearTimeout(timer)
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image export unavailable')
    if (background !== 'transparent') { context.fillStyle = background; context.fillRect(0, 0, width, height) }
    context.drawImage(image, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image encoding failed')), 'image/png'))
  } finally {
    if (timer) clearTimeout(timer)
    image.onload = null
    image.onerror = null
    image.src = ''
    URL.revokeObjectURL(url)
    canvas.width = 0
    canvas.height = 0
  }
}

export async function readChartFile(file: File, maximum = 1024 * 1024): Promise<string> {
  if (file.size > maximum) throw new Error('File exceeds input limits')
  const buffer = await file.arrayBuffer()
  const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^\uFEFF/, '')
  if (text.length > maximum) throw new Error('File exceeds input limits')
  return text
}
