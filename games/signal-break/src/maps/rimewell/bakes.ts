import { ImageLoader } from 'three'
import { readBakes } from '../bakes.ts'

export function loadLighting() {
  return readBakes({
    light: new URL('../../../assets/maps/rimewell/lighting/light.avif', import.meta.url).href,
    slope: new URL('../../../assets/maps/rimewell/lighting/slope.avif', import.meta.url).href,
    probes: new URL('../../../assets/maps/rimewell/lighting/probes.avif', import.meta.url).href,
    shades: new URL('../../../assets/maps/rimewell/lighting/shades.webp', import.meta.url).href,
  })
}

export function loadReflections() {
  return new ImageLoader().loadAsync(new URL('../../../assets/maps/rimewell/lighting/specular.avif', import.meta.url).href)
}
