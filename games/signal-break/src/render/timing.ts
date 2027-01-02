export const frameLimits = [0, 60, 90, 120, 144] as const
export type FrameLimit = typeof frameLimits[number]

export function isFrameLimit(value: unknown): value is FrameLimit {
  return frameLimits.some(limit => limit === value)
}

export function framePacer(limit: FrameLimit) {
  const interval = limit ? 1000 / limit : 0
  let next = -Infinity
  return (now: number) => {
    // Allow for rounded rAF timestamps. Carry fractional refreshes (e.g.
    // 60 on 165 Hz), but never try to make up a backlog after a stall.
    if (now + .25 < next) return false
    next = (now - next >= interval ? now : next) + interval
    return true
  }
}

export interface FrameTiming {
  raf: number
  callback: number
  main: number
  gpu?: number
}

function distribution(sorted: number[]) {
  const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1]!
  return [percentile(.5), percentile(.95), sorted.at(-1)!]
}

export function summarize(frames: readonly FrameTiming[]) {
  if (!frames.length) return
  const ascending = (a: number, b: number) => a - b
  const intervals = frames.map(frame => frame.raf).sort(ascending)
  const gpu: number[] = []
  for (const frame of frames) if (frame.gpu !== undefined) gpu.push(frame.gpu)
  const fps = (times: number[]) => 1000 * times.length / times.reduce((sum, ms) => sum + ms, 0)

  // Use the mean duration of the slowest 1%, not the mean of instantaneous rates.
  return {
    fps: fps(intervals),
    low: frames.length >= 100 ? fps(intervals.slice(-Math.ceil(frames.length / 100))) : undefined,
    raf: distribution(intervals),
    callback: distribution(frames.map(frame => frame.callback).sort(ascending)),
    main: distribution(frames.map(frame => frame.main).sort(ascending)),
    gpu: gpu.length ? distribution(gpu.sort(ascending)) : undefined,
  }
}

interface TimerExtension {
  readonly TIME_ELAPSED_EXT: number
  readonly GPU_DISJOINT_EXT: number
}

export function gpuTimer(gl: WebGL2RenderingContext) {
  const ext: TimerExtension | null = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  if (!ext) return
  const query = gl.createQuery()
  if (!query) {
    console.warn('Could not allocate a Signal Break GPU timer query.')
    return
  }

  // Reuse a single query at most ten times per second. Never wait for the GPU
  // or attribute a late result to the frame that happened to collect it.
  let pending: FrameTiming | undefined
  let next = 0
  const end = () => gl.endQuery(ext.TIME_ELAPSED_EXT)
  return {
    begin(now: number, frame: FrameTiming) {
      if (now < next || gl.isContextLost()) return
      next = now + 100
      if (pending) {
        if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          const ns: unknown = gl.getQueryParameter(query, gl.QUERY_RESULT)
          if (typeof ns === 'number' && Number.isFinite(ns) && ns > 0) pending.gpu = ns / 1e6
        }
      }
      pending = frame
      gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
      return end
    },
    dispose() {
      if (!gl.isContextLost()) gl.deleteQuery(query)
    },
  }
}
