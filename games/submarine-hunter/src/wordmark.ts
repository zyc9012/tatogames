import type { Language } from '@tatogames/platform'

const letters: Record<string, string> = {
  S: 'M1 0H7V1H8V3H5V2H3V4H7V5H8V9H7V10H1V9H0V7H3V8H5V6H1V5H0V1H1Z',
  U: 'M0 0H3V8H5V0H8V9H7V10H1V9H0Z',
  B: 'M0 0H7V1H8V4H7V6H8V9H7V10H0Z M3 2V4H5V2Z M3 6V8H5V6Z',
  M: 'M0 10V0H3V1H4V3H6V1H7V0H10V10H7V5H6V7H4V5H3V10Z',
  A: 'M0 10V2H1V1H2V0H6V1H7V2H8V10H5V7H3V10Z M3 2V5H5V2Z',
  R: 'M0 0H7V1H8V6H6V7H7V8H8V10H5V9H4V7H3V10H0Z M3 2V5H5V2Z',
  I: 'M0 0H4V10H0Z',
  N: 'M0 10V0H3V2H4V3H5V5H6V0H9V10H6V9H5V7H4V6H3V10Z',
  E: 'M0 0H8V2H3V4H7V6H3V8H8V10H0Z',
  H: 'M0 0H3V4H5V0H8V10H5V6H3V10H0Z',
  T: 'M0 0H8V2H5.5V10H2.5V2H0Z',
}

function latin(word: string) {
  let x = 0

  return [...word].map(letter => {
    const shape = `<path transform="translate(${x})" d="${letters[letter]}"/>`

    // Advance by the glyph width plus one grid unit of spacing.
    x += letter === 'M' ? 11 : letter === 'I' ? 5 : letter === 'N' ? 10 : 9
    return shape
  }).join('')
}

const water = 'M0 0H3V1H4V4H2V3H0Z M0 6H3V7H4V10H2V9H0Z M0 17H1V15H2V12H4V17H3V19H2V20H0Z'
const rising = `M0 0H3V1H4V4H2V3H0Z M0 6H4V14H5V16H7V17H21V20H6V19H4V18H3V19H1V20H0V16H1V15H2V9H0Z
  M6 3H8V2H7V0H10V2H11V3H15V2H16V0H19V2H18V3H21V6H15V10H18V7H21V13H14V15H12V16H8V14H10V13H6V7H9V10H12V6H6Z`
const tide = `${water} M5 2H8V0H10V2H13V4H10V5H13V14H10V15H13V17H10V20H8V17H5V15H8V14H5V5H8V4H5Z
  M7 7V8H11V7Z M7 10V12H11V10Z M14 0H21V20H17V17H19V14H16V19H15V20H12V18H13V17H14Z M16 3V6H19V3Z M16 8V11H19V8Z`

const hunt = `M0 1H2V2H3V1H4V0H6V3H5V4H4V5H5V7H6V19H5V20H1V17H3V13H2V14H0V10H1V9H2V8H3V7H2V6H1V7H0V4H1V3H0Z
  M7 2H9V0H12V2H16V0H19V2H21V5H19V7H21V9H7V7H9V5H7Z M12 5V7H16V5Z
  M8 10H20V20H8Z M11 12V14H17V12Z M11 16V18H17V16Z`

const dive = `${water} M5 1H7V0H10V1H12V3H10V4H12V6H10V7H11V8H12V10H10V9H9V8H8V9H7V10H5V8H6V7H7V6H5V4H7V3H5Z
  M13 1H16V0H19V1H21V3H19V4H21V6H19V7H20V8H21V10H19V9H18V8H17V9H16V10H13V8H15V7H16V6H13V4H16V3H13Z
  M6 11H20V20H6Z M9 13V14.5H17V13Z M9 16.5V18H17V16.5Z`

function raised(id: string, color: string, position: string) {
  return `<g transform="${position}" stroke-linejoin="round">
    <use href="#${id}" stroke="#061b39" stroke-width="2.5" fill="#061b39" y="1.15"/>
    <use href="#${id}" stroke="#061b39" stroke-width="2.3" fill="#061b39"/>
    <use href="#${id}" fill="${color === 'ice' ? '#3272a5' : '#c34e16'}" y=".7"/>
    <use href="#${id}" fill="url(#${color})"/>
  </g>`
}

export function wordmark(language: Language) {
  const zh = language === 'zh'

  return `<svg class="wordmark" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="${zh ? '-4 -3 100 35' : '-3 -3 88 32'}">
    <defs>
      <linearGradient id="ice" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="#fff"/><stop offset=".54" stop-color="#fffbe8"/><stop offset=".55" stop-color="#ddfaff"/>
        <stop offset=".87" stop-color="#bef0ff"/><stop offset=".88" stop-color="#77c2e9"/>
      </linearGradient>
      <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="#fff5a2"/><stop offset=".16" stop-color="#ffe64f"/><stop offset=".54" stop-color="#ffd135"/>
        <stop offset=".55" stop-color="#ffb321"/><stop offset=".86" stop-color="#ffa01c"/><stop offset=".87" stop-color="#ff7920"/>
      </linearGradient>
      <g id="sub" fill-rule="evenodd">${latin('SUBMARINE')}</g>
      <g id="hunter" fill-rule="evenodd">${latin('HUNTER')}</g>
      <path id="wing" d="M0 0H10V2H1V1H0Z M2 3H10V5H3V4H2Z M5 6H10V8H6V7H5Z"/>
      ${zh ? `<g id="ch-one" fill-rule="evenodd"><path d="${rising}"/><path transform="translate(23)" d="${tide}"/></g>
        <g id="ch-two" fill-rule="evenodd"><path d="${hunt}"/><path transform="translate(23)" d="${dive}"/></g>` : ''}
    </defs>
    <g transform="translate(2 0) skewX(-6)">
      ${zh
        ? raised('ch-one', 'ice', 'translate(0)') + raised('ch-two', 'sun', 'translate(46)') +
          raised('sub', 'ice', 'translate(15 24) scale(.46 .5)') +
          raised('hunter', 'ice', 'translate(54 24) scale(.46 .5)') +
          raised('wing', 'sun', 'translate(4 24.4) scale(.84 .52)') +
          raised('wing', 'sun', 'translate(90 24.4) scale(-.84 .52)')
        : raised('sub', 'ice', 'translate(0)') +
          raised('hunter', 'sun', 'translate(11.7 12.2) scale(1.075 1.15)') +
          raised('wing', 'sun', 'translate(-1 13.9)') +
          raised('wing', 'sun', 'translate(82.5 13.9) scale(-1 1)')}
    </g>
  </svg>`
}
