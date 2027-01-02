import { LinearFilter, TextureLoader, type Group, type WebGLRenderer } from 'three'
import type { MapId } from '../maps/index.ts'
import { stages } from '../maps/stages.ts'
import type { WeaponName } from '../simulation/firearm.ts'
import { gunDetail } from './gun-detail.ts'
import { finish } from './materials.ts'
import { loadModel } from './models.ts'
import { fitScopeGlass } from './optics.ts'

export type WeaponModels = Record<WeaponName, Group>

async function loadWeapons() {
  const guns = await Promise.all([
    loadModel(new URL('../../assets/weapons/usp.glb.gz', import.meta.url).href),
    loadModel(new URL('../../assets/weapons/desert-eagle.glb.gz', import.meta.url).href),
    loadModel(new URL('../../assets/weapons/ak-47.glb.gz', import.meta.url).href),
    loadModel(new URL('../../assets/weapons/m4a4.glb.gz', import.meta.url).href),
    loadModel(new URL('../../assets/weapons/awp.glb.gz', import.meta.url).href),
  ])
  const [usp, eagle, ak, m4a4, awp] = guns
  const weapons: WeaponModels = {
    USP: usp.scene, 'Desert Eagle': eagle.scene, 'AK-47': ak.scene, M4A4: m4a4.scene, AWP: awp.scene,
  }
  return { weapons, selectGunDetail: gunDetail(guns) }
}

// Decoded and uploaded now, not in the middle of a fight.
async function loadSheet(renderer: WebGLRenderer, url: string) {
  const sheet = await new TextureLoader().loadAsync(url)
  await sheet.image.decode()
  sheet.minFilter = LinearFilter
  sheet.generateMipmaps = false
  renderer.initTexture(sheet)
  return sheet
}

export async function loadArt(renderer: WebGLRenderer, map: MapId) {
  const [stage, attacker, defender, arms, guns, knife, device, grenades, explosion] = await Promise.all([
    stages[map]().then(({ load }) => load(renderer)),
    loadModel(new URL('../../assets/characters/attacker.glb.gz', import.meta.url).href),
    loadModel(new URL('../../assets/characters/defender.glb.gz', import.meta.url).href),
    loadModel(new URL('../../assets/characters/arms.glb.gz', import.meta.url).href),
    loadWeapons(),
    loadModel(new URL('../../assets/weapons/knife.glb.gz', import.meta.url).href),
    loadModel(new URL('../../assets/weapons/disruptor.glb.gz', import.meta.url).href),
    loadModel(new URL('../../assets/weapons/grenades.glb.gz', import.meta.url).href),
    loadSheet(renderer, new URL('../../assets/effects/explosion.avif', import.meta.url).href),
  ])
  const { machining, weave } = stage.materials
  for (const model of [knife.scene, ...Object.values(guns.weapons)]) finish(model, machining, weave)
  fitScopeGlass(guns.weapons.AWP)
  return {
    stage, ...guns, arms: arms.scene, knife: knife.scene, device: device.scene, grenades: grenades.scene, explosion,
    units: { attacker: attacker.scene, defender: defender.scene },
  }
}

export type Art = Awaited<ReturnType<typeof loadArt>>
