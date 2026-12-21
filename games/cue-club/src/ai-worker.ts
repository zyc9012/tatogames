import type { ComputerRequest } from './computer.ts'
import { planEight } from './eight-ai.ts'
import { planNine } from './nine-ai.ts'
import { planSnooker } from './snooker-ai.ts'

self.onmessage = ({ data }: MessageEvent<ComputerRequest>) => {
  const { discipline, position, difficulty } = data
  switch (discipline) {
    case 'eight': return self.postMessage(planEight(position, difficulty))
    case 'nine': return self.postMessage(planNine(position, difficulty))
    case 'snooker': return self.postMessage(planSnooker(position, difficulty))
  }
}
