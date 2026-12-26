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
  // A clothes peg
  liners: {
    base: '#3fa9e0', deep: '#2480b5', trim: '#ff6f61', light: '#fdf6e3', shorts: '#fdf6e3', stripe: '#3fa9e0', ink: '#1c74a8', badge: '#7fd0f7',
    emblem: 'M7.500 1.500h9l1.500 8.500-2 2 1.500 10.500h-3.700L12 13.500l-1.800 9H6.500L8 12l-2-2Z',
  },
  // A crescent moon
  night: {
    base: '#2b3566', deep: '#1d2449', trim: '#ff9f2e', light: '#ffe26a', shorts: '#1d2449', stripe: '#ff9f2e', ink: '#2b3566', badge: '#ffb14f',
    emblem: 'M14.500 1.500a10.500 10.500 0 1 0 8 14.500A9 9 0 0 1 14.500 1.500Z',
  },
  // A five-petalled flower
  bloomers: {
    base: '#2f8f5b', deep: '#1f6b44', trim: '#ffb3c7', light: '#fff0f3', shorts: '#fff0f3', stripe: '#2f8f5b', ink: '#22774a', badge: '#ffb3c7',
    emblem: 'M12 2a4 4 0 0 0-3.900 5A4 4 0 1 0 6 14.300 4 4 0 1 0 12 18.500a4 4 0 1 0 6-4.200A4 4 0 1 0 15.900 7 4 4 0 0 0 12 2Zm0 7.500a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
  },
  // An open book
  bookends: {
    base: '#96324f', deep: '#6d203b', trim: '#e9c46a', light: '#f6ead2', shorts: '#f3e6c9', stripe: '#96324f', ink: '#8e2f4f', badge: '#f0cf7d',
    emblem: 'M1.500 4.500c3.500-1.500 7-1.300 9.700.6v15.400c-2.700-1.700-6.200-1.900-9.700-.5Zm21 0c-3.500-1.500-7-1.300-9.700.6v15.400c2.700-1.700 6.200-1.900 9.700-.5Z',
  },
  // Three lozenges
  understudies: {
    base: '#f2b632', deep: '#231d2e', trim: '#231d2e', light: '#fff5da', shorts: '#231d2e', stripe: '#f2b632', ink: '#8a5c00', badge: '#f2b632',
    emblem: 'M12 1l5 7.500-5 7.500-5-7.500ZM5.500 11l4 6-4 6-4-6ZM18.500 11l4 6-4 6-4-6Z',
  },
  // A clock at ten past four
  seconds: {
    base: '#c8643c', deep: '#9b4526', trim: '#2d6f77', light: '#f2dfb4', shorts: '#2d6f77', stripe: '#f2dfb4', ink: '#a8481f', badge: '#f0a274',
    emblem: 'M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21Zm0 3a7.500 7.500 0 1 1 0 15 7.500 7.500 0 0 1 0-15ZM10.900 6.500h2.200v4.900l3.600 2.100-1.100 1.900-4.700-2.700Z',
  },
}
