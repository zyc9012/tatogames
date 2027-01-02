import { ImageLoader } from 'three'
import { readBakes } from '../bakes.ts'

export function loadLighting() {
  return readBakes({
    light: new URL('../../../assets/maps/mistweir/lighting/light.avif', import.meta.url).href,
    slope: new URL('../../../assets/maps/mistweir/lighting/slope.avif', import.meta.url).href,
    probes: new URL('../../../assets/maps/mistweir/lighting/probes.avif', import.meta.url).href,
    shades: new URL('../../../assets/maps/mistweir/lighting/shades.webp', import.meta.url).href,
  })
}

export function loadReflections() {
  return new ImageLoader().loadAsync(new URL('../../../assets/maps/mistweir/lighting/specular.avif', import.meta.url).href)
}
