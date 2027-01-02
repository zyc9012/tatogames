import type { Quality } from '../render/quality.ts'
import { gpuTimer, summarize, type FrameTiming } from '../render/timing.ts'
import { element, text } from './dom.ts'
import type { Text } from './locale.ts'

const capacity = 300

export class Diagnostics {
  private readonly panel = element('diagnostics')
  private readonly plot = this.panel.querySelector('polyline')!
  private readonly timer: ReturnType<typeof gpuTimer>
  private readonly frames: FrameTiming[] = []
  private previous: number | undefined
  private started = 0
  private current: FrameTiming | undefined

  constructor(gl: WebGL2RenderingContext, quality: Quality, t: Text) {
    this.timer = gpuTimer(gl)
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer: unknown = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
    text(element('gpu-name'), typeof renderer === 'string' ? renderer : 'WebGL 2')
    text(element('draw-size'), `${t[quality]} · ${gl.drawingBufferWidth}×${gl.drawingBufferHeight}`)
    text(element('gpu-status'), this.timer ? t.sampling : t.noGpuTimer)
    this.refresh()
    this.panel.hidden = false
  }

  beginFrame(now: number) {
    // rAF timestamps can be evenly spaced even when the main thread starts late.
    const start = performance.now()
    this.current = this.previous !== undefined && now > this.previous
      ? { raf: now - this.previous, callback: start - this.started, main: 0 }
      : undefined
    this.previous = now
    this.started = start
  }

  beginDraw() {
    if (this.current) return this.timer?.begin(this.started, this.current)
    return undefined
  }

  endFrame() {
    if (!this.current) return
    this.current.main = performance.now() - this.started
    this.frames.push(this.current)
    if (this.frames.length > capacity) this.frames.shift()
  }

  refresh() {
    const stats = summarize(this.frames)
    text(element('frame-samples'), String(this.frames.length))
    text(element('average-fps'), stats?.fps.toFixed(1) ?? '—')
    text(element('low-fps'), stats?.low?.toFixed(1) ?? '—')
    for (const key of ['raf', 'callback', 'main', 'gpu'] as const) {
      const values = stats?.[key]
      const row = element(`timing-${key}`)
      row.querySelectorAll('td').forEach((cell, i) => text(cell, values ? values[i]!.toFixed(1) : '—'))
    }
    element('timing-gpu').hidden = !stats?.gpu
    element('gpu-missing').hidden = !!stats?.gpu

    const left = capacity - this.frames.length
    this.plot.setAttribute('points', this.frames.map(({ raf }, i) =>
      `${left + i},${(40 - Math.min(raf, 40)).toFixed(1)}`).join(' '))
  }

  dispose() {
    this.timer?.dispose()
    this.panel.hidden = true
  }
}
