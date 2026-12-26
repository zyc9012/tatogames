import type { TeamId } from '../simulation/roster.ts'

export interface Theme {
  // Jersey, its darker shade, its trim and its pale accent.
  base: string
  deep: string
  trim: string
  light: string
  shorts: string
  stripe: string
  // Dark enough to read on the cream scoreboard.
  ink: string
  // A mark in a 24 by 24 box, worn on the chest and shown beside the name, and its color on dark panels.
  emblem: string
  badge: string
}

export const themes: Record<TeamId, Theme> = {
  puddle: {
    base: '#ff5a43', deep: '#dc3b2e', trim: '#ffc93c', light: '#fff2d9', shorts: '#fff2d9', stripe: '#ff5a43', ink: '#d8371f', badge: '#ff5a43',
    emblem: 'M12 1.500C8 7.500 4.500 11.500 4.500 15.500a7.500 7.500 0 0 0 15 0C19.500 11.500 16 7.500 12 1.500Z',
  },
  deep: {
    base: '#4636b4', deep: '#2f2487', trim: '#b7f04a', light: '#8f7df2', shorts: '#2a2270', stripe: '#b7f04a', ink: '#4636b4', badge: '#b7f04a',
    emblem: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13Zm0 3.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  },
}
