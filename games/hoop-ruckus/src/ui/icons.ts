import type { GearId } from '../simulation/gear.ts'

// Outlines in a 24 by 24 box, one for each thing to wear.
export const gearIcons: Record<GearId, string> = {
  kite: 'M12 2l6.500 7L12 16 5.500 9ZM12 2v14M5.500 9h13M12 16q-3.500 1.700-.5 3.300t-1 3.200',
  mitts: 'M7 21v-4.500q-4-2-4-6.500 0-1.700 1.500-1.700T6.500 11V7a4.700 4.700 0 0 1 9.400 0v9.500L15 21ZM7 17h8.500',
  boots: 'M7 3h7v9.500l6 3.300V20H5.500L7 12.500ZM5.500 17H20M7 7h7',
  socks: 'M9 2h7v11l-5.500 7.200a3.800 3.800 0 0 1-6-4.600L9 10.500ZM9 6h7M9 9.500h7',
  toffee: 'M8 8h8v8H8ZM8 11 3 7v10l5-4M16 11l5-4v10l-5-4M8 12.500 12.500 8M11 16l5-5',
  wrench: 'M15.500 3a5.200 5.200 0 0 0-5 7L3.500 17l3.500 3.500 7-7a5.200 5.200 0 0 0 6.500-6.800l-3.200 3.100-2.900-.6-.6-2.900Z',
  watch: 'M12 7a7.200 7.200 0 1 0 .01 0ZM12 7V3M9.500 2.500h5M18 8l1.500-1.500M12 10.500v3.700l2.500 1.500',
  thermos: 'M8 9h8v12.500H8ZM9.500 9V6h5v3M10.500 2.500h3V6h-3ZM8 13h8M8 17h8',
  urchin: 'M12 8a4 4 0 1 0 .01 0ZM12 2v4m0 12v4M2 12h4m12 0h4M5 5l2.800 2.800m8.400 8.400L19 19M19 5l-2.800 2.800M7.800 16.200 5 19',
  glasses: 'M3 8.500h6.500V19H3ZM14.500 8.500H21V19h-6.500ZM9.500 12h5M4.500 5h3.500v3.500H4.500ZM16 5h3.500v3.500H16Z',
  radio: 'M3 9h18v11.500H3ZM8.500 12.200a2.600 2.600 0 1 0 .01 0ZM14.500 13h3.500M14.500 16.500h3.500M6 9l11.500-6',
  ticket: 'M3 6.500h18v3.800a1.700 1.700 0 0 0 0 3.400v3.800H3v-3.800a1.700 1.700 0 0 0 0-3.400ZM15 6.500v2.300m0 2v2.400m0 2v2.300',
}

const box = 'http://www.w3.org/2000/svg'

export function icon(path: string, name = '') {
  const svg = document.createElementNS(box, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  if (name) svg.setAttribute('class', name)
  const line = document.createElementNS(box, 'path')
  line.setAttribute('d', path)
  svg.append(line)
  return svg
}
