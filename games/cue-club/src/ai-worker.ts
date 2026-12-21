import type { ComputerRequest } from './computer.ts'
import { planEight } from './eight-ai.ts'
import { planNine } from './nine-ai.ts'

self.onmessage = ({ data }: MessageEvent<ComputerRequest>) => {
  const { discipline, position, difficulty } = data
  self.postMessage(discipline === 'eight' ? planEight(position, difficulty) : planNine(position, difficulty))
}
