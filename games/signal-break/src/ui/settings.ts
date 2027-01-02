import type { Language } from '@tatogames/platform'
import { profile } from '../profile.ts'
import { isPixelCap, isQuality, pixelCaps, presets } from '../render/quality.ts'
import { frameLimits, isFrameLimit } from '../render/timing.ts'
import { element } from './dom.ts'
import type { Text } from './locale.ts'

const frameLimit = document.querySelector<HTMLSelectElement>('#frame-limit')!
const pixelCap = document.querySelector<HTMLSelectElement>('#pixel-cap')!
const sensitivity = document.querySelector<HTMLInputElement>('#sensitivity')!
const languages = [...document.querySelectorAll<HTMLButtonElement>('.languages button')]

// Only the middle preset leaves the number of pixels to the player.
function showPixelCap(t: Text, language: Language) {
  const { quality } = profile
  pixelCap.disabled = quality !== 'balanced'
  const caps = pixelCap.disabled ? [presets[quality].pixels] : pixelCaps
  pixelCap.replaceChildren(...caps.map(cap => {
    const n = language === 'zh' ? String(Math.round(cap / 10000)) : (cap / 1e6).toFixed(2)
    return new Option(t.pixels.replace('{n}', n), String(cap))
  }))
  if (!pixelCap.disabled) pixelCap.value = String(profile.pixelCap)
}

function showSensitivity() {
  element('settings').querySelector('output')!.value = `${profile.sensitivity}%`
}

// What a player sets once. `changed` saves it, and draws the scene anew when
// it looks different.
export function bindSettings(changed: (redraw: boolean) => void, speak: (language: Language) => void) {
  let text: Text, tongue: Language

  for (const option of element('settings').querySelectorAll<HTMLInputElement>('input[name="quality"]')) {
    const quality = option.value
    if (!isQuality(quality)) throw new Error(`Unknown Signal Break quality: ${quality}`)
    option.checked = quality === profile.quality
    option.addEventListener('change', () => {
      if (!option.checked) return
      profile.quality = quality
      showPixelCap(text, tongue)
      changed(true)
    })
  }

  frameLimit.addEventListener('change', () => {
    const limit = Number(frameLimit.value)
    if (!isFrameLimit(limit)) throw new RangeError(`Invalid FPS limit: ${frameLimit.value}`)
    profile.frameLimit = limit
    changed(false)
  })
  pixelCap.addEventListener('change', () => {
    const cap = Number(pixelCap.value)
    if (!isPixelCap(cap)) throw new RangeError(`Invalid pixel cap: ${pixelCap.value}`)
    profile.pixelCap = cap
    changed(true)
  })

  sensitivity.value = String(profile.sensitivity)
  showSensitivity()
  sensitivity.addEventListener('input', () => {
    profile.sensitivity = sensitivity.valueAsNumber
    showSensitivity()
  })
  sensitivity.addEventListener('change', () => changed(false))

  for (const choice of languages) choice.addEventListener('click', () => speak(choice.lang === 'en' ? 'en' : 'zh'))

  return (t: Text, language: Language) => {
    text = t
    tongue = language
    for (const choice of languages) choice.setAttribute('aria-pressed', String(choice.lang.startsWith(language)))
    frameLimit.replaceChildren(...frameLimits.map(limit => new Option(limit ? `${limit} FPS` : t.displayRate, String(limit))))
    frameLimit.value = String(profile.frameLimit)
    showPixelCap(t, language)
  }
}
