import { once } from 'node:events'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'

// Calls an exported function of a module in as many threads as there are
// processors. Those keep the module, so later runs start at once.
export function threads<Work extends (job: never) => unknown>(module: string, name: string) {
  type Result = Awaited<ReturnType<Work>>
  const workers: Worker[] = []
  return {
    // The results come in the order of the jobs, whichever ends first.
    async run(jobs: readonly Parameters<Work>[0][]) {
      const results: Result[] = [], queue = [...jobs.entries()]
      const count = Math.min(jobs.length, Math.max(1, availableParallelism() - 1))
      while (workers.length < count)
        workers.push(new Worker(new URL(import.meta.url), { workerData: { entry: import.meta.url, module, name } }))
      await Promise.all(workers.slice(0, count).map(async worker => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          worker.postMessage(next[1])
          const [result] = await once(worker, 'message') as [Result]
          results[next[0]] = result
        }
      }))
      return results
    },
    async close() {
      await Promise.all(workers.splice(0).map(worker => worker.terminate()))
    },
  }
}

// The module may import this file from another checkout, where it must not answer as well.
if (!isMainThread && parentPort && workerData.entry === import.meta.url) {
  const port = parentPort, { module, name } = workerData as { module: string, name: string }
  const work = import(module).then((exports: Record<string, (job: unknown) => unknown>) => exports[name]!)
  port.on('message', async (job: unknown) => port.postMessage(await (await work)(job)))
}
