import { planNine, type NineRequest } from './nine-ai.ts'

self.onmessage = ({ data }: MessageEvent<NineRequest>) => {
  self.postMessage(planNine(data.position, data.difficulty))
}
