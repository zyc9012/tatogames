import {
  MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type MeshStandardMaterialParameters, type Texture,
} from 'three'
import { lightSheet, lightTrim, surfaceShader, sway, type BakedLight } from '../render/baked.ts'
import { layered, layerTextures, reliefDone } from '../render/layers.ts'
import type { Skin } from './fabric.ts'

// How a finish has aged. Each kind reads the stains of the weather texture,
// which hold runs of rain, blotches and moss, and the metres to the ground
// and to the eaves.
const weathering = {
  // Lime wash darkens where rain runs off the copings and splashes the foot.
  streaked: `
    float runs = smoothstep(.42, .95, stains.r) * exp(-.62 * vSurface.z) + .55 * exp(-4.5 * vSurface.z);
    float damp = exp(-1.9 * vSurface.y) * smoothstep(-.15, .75, stains.g) + .5 * exp(-9.0 * vSurface.y);
    diffuseColor.rgb *= mix(.86, 1.05, stains.g) * mix(vec3(1.0), vec3(.52, .53, .52), clamp(runs, 0.0, .86));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(.58, .59, .52), clamp(damp, 0.0, .85));`,
  // Rain draws long dark runs down concrete and washes some lime out of it.
  // Moss keeps to the damp, below copings and along the ground.
  rained: `
    float runs = smoothstep(.5, .95, stains.r) * (.2 + .8 * exp(-.34 * vSurface.z)) + .45 * exp(-5.0 * vSurface.z);
    float damp = .7 * exp(-2.6 * vSurface.y) * smoothstep(-.1, .8, stains.g) + .45 * exp(-10.0 * vSurface.y);
    float salts = smoothstep(.8, .98, 1.0 - stains.r) * smoothstep(.5, .9, stains.g);
    float moss = (exp(-2.2 * vSurface.y) + .8 * exp(-3.0 * vSurface.z)) * smoothstep(.45, .95, stains.g) * (.35 + .65 * stains.b);
    diffuseColor.rgb *= mix(.9, 1.05, stains.g) * mix(vec3(1.0), vec3(.50, .51, .46), clamp(runs, 0.0, .8));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .62, .58), .2 * salts);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(.55, .56, .49), clamp(damp, 0.0, .85));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .125, .052), .6 * clamp(moss, 0.0, 1.0));`,
  // Kiln brick is sooty towards the top and pale with salts near the ground.
  sooty: `
    diffuseColor.rgb *= mix(vec3(.66, .64, .66), vec3(1.14, 1.08, 1.02), stains.g);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(.34, .33, .34), clamp(smoothstep(.3, .9, stains.r) * exp(-.5 * vSurface.z), 0.0, .8));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .33, .30), .5 * exp(-2.3 * vSurface.y) * smoothstep(.35, .9, stains.g));`,
  // Moss creeps along the shaded courses.
  mossy: `
    diffuseColor.rgb *= mix(vec3(.72, .74, .76), vec3(1.12, 1.1, 1.02), stains.g);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.055, .068, .03), .55 * smoothstep(.66, .97, stains.g) * stains.b);`,
  // Paving is still wet. Water stands in the hollows and fills the joints.
  wet: `
    float joints = 1.0 - smoothstep(.02, .16, dot(diffuseColor.rgb, vec3(.333)));
    pool = smoothstep(.0, .14, stains.g - poolOf[finish] + .1 * joints);
    soaked = smoothstep(.25, .8, stains.g + .3 * joints);
    diffuseColor.rgb *= mix(1.0, .74, max(soaked, pool));`,
  // Dry paving is worn pale where people walk and dark where dirt collects.
  trodden: `
    diffuseColor.rgb *= mix(vec3(.80, .79, .78), vec3(1.08, 1.07, 1.04), stains.g);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(.84, .82, .79), smoothstep(.4, .95, stains.r) * (.4 + .6 * stains.b));`,
  // Trodden salt drinks the brine that seeps out of it, and holds the rest in
  // wide shallow pools.
  briny: `
    float slow = texture2D(weather, vMapUv * spanOf[finish] * .29 + .4).g;
    float wet = .64 * slow + .36 * stains.g;
    pool = smoothstep(0.0, .05, wet - poolOf[finish]);
    soaked = smoothstep(.36, .74, wet);
    diffuseColor.rgb *= mix(1.03, .84, max(soaked, pool)) * mix(.96, 1.03, stains.b);`,
  // Salt climbs out of the ground into walls and dries there, white along the
  // foot. Above it the frost has bleached the boards in streaks.
  salted: `
    float runs = smoothstep(.45, .95, stains.r) * (.25 + .75 * exp(-.45 * vSurface.z)) + .5 * exp(-4.0 * vSurface.z);
    float tide = smoothstep(.05, .5, stains.g + .5 - 1.7 * vSurface.y);
    diffuseColor.rgb *= mix(.82, 1.12, stains.g) * mix(vec3(1.0), vec3(.56, .56, .58), clamp(runs, 0.0, .8));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .49, .46), .5 * tide * (.4 + .6 * stains.b));`,
  // Rock salt lies in beds, clean ones between darker bands of clay. They dip
  // and fold through the whole mine, so they follow the place and not the wall.
  bedded: `
    vec3 at = cameraPosition - vViewPosition * mat3(viewMatrix);
    float bed = at.y + .05 * at.x + 1.05 * sin(at.x * .19 + at.z * .11 + 1.3 * sin(at.z * .083)) + .5 * sin(at.z * .31 - at.x * .13)
      + .15 * sin(at.x * .93 + 2.0 * sin(at.z * .41)) + .11 * sin(at.z * 1.17 + at.y * .8) + .34 * (stains.g - .5);
    float broad = bedding(bed * .5), thin = bedding(bed * 2.3 + 7.0), fine = bedding(bed * 7.1 + 3.0);
    float near = 1.0 - smoothstep(.12, .5, fwidth(bed) * 7.1);
    diffuseColor.rgb *= mix(.95, 1.04, stains.g);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.89, .81, .73), .5 * smoothstep(.5, .8, broad));
    diffuseColor.rgb *= 1.0 - (.44 * smoothstep(.68, .80, thin) + .34 * near * smoothstep(.70, .84, fine)) * (.3 + .7 * stains.b);`,
}
export type Kind = keyof typeof weathering

export interface Coating<Name extends string> {
  // Metres per repeat, roughness and how strongly the relief shows. Timbers
  // also give the width of one board in the texture.
  tile: number
  rough: number
  relief: number
  board?: number
  upright?: boolean
  // Another finish whose textures it borrows, and a colour of its own.
  from?: Name
  tint?: number
  // The metres over which its stains repeat, the share of wet ground below
  // water and the roughness of dry ground.
  age?: { kind: Kind, span: number, pools?: number, dry?: number }
}

export type Extra = 'iron' | 'glass' | 'glow' | 'bulb' | 'glaze' | 'cloth' | 'paint' | 'prop' | 'leaf'
export type SkinsOf<Name extends string> = Record<Name | Extra, Skin>
export type Coatings<Name extends string> = Record<Name, readonly [colour: Texture, relief: Texture]>

// Lit paper and lamps. Tints give the colour of their light, and the texture
// coordinates run from 0 to 1 so that a pane fades towards its frame. Panes
// light their surroundings in the bake. Bulbs leave that to their lamps.
export const glowStrength = 3.4

// Each bed has a shade of its own, and neighbours blend into each other.
const bedding = `
  float bedding(float at) {
    float below = floor(at), rise = smoothstep(0.0, 1.0, at - below);
    vec2 shade = fract(sin(vec2(below, below + 1.0) * 12.9898) * 4375.8545);
    return mix(shade.x, shade.y, rise);
  }
`

const table = (values: readonly number[]) => `float[](${values.map(v => v.toFixed(4)).join(', ')})`

export interface Sources {
  prop: Skin
  leaf: Skin
  weave: Texture
  breeze: { value: number }
}

// One material for the broad faces of a map and another for its trims. The
// finish of each vertex picks a layer of the textures and how it has aged.
export function createSkins<Name extends string>(finishes: Readonly<Record<Name, Coating<Name>>>, coatings: Partial<Coatings<Name>>,
  weather: Texture, { prop, leaf, weave, breeze }: Sources, light?: BakedLight) {
  const names = Object.keys(finishes) as Name[]
  const own = names.filter(name => !finishes[name].from)
  const images = own.map(name => coatings[name]!)
  weather.wrapS = weather.wrapT = RepeatWrapping
  for (const [colour] of images) colour.colorSpace = SRGBColorSpace
  const colours = images.map(([colour]) => colour)
  const layers = layerTextures(colours, images.map(([, relief]) => relief))
  const make = (name: string, rough: number, layer: string) => {
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: rough })
    material.name = name
    // The baker samples the images themselves.
    material.userData.colours = names.map(n => coatings[finishes[n].from ?? n]![0])
    layered(material, layers, layer)
    return material
  }

  const ages = names.map(name => finishes[name].age)
  const kinds = [...new Set(ages.flatMap(a => a ? [a.kind] : []))]
  const borrows = own.length < names.length
  const layerOf = borrows ? `\n  const float layerOf[] = ${table(names.map(name => own.indexOf(finishes[name].from ?? name)))};` : ''
  const layer = (finish: string) => borrows ? `layerOf[int(${finish} + .5)]` : finish
  const aging = `${kinds.includes('bedded') ? bedding : ''}
  uniform sampler2D weather;
  const float kindOf[] = ${table(ages.map(a => a ? kinds.indexOf(a.kind) + 1 : 0))};
  const float spanOf[] = ${table(names.map((name, i) => finishes[name].tile / (ages[i]?.span ?? 6)))};
  const float roughOf[] = ${table(names.map(name => finishes[name].rough))};
  const float reliefOf[] = ${table(names.map(name => finishes[name].relief))};
  const float poolOf[] = ${table(ages.map(a => a?.pools === undefined ? 2 : 1 - a.pools))};
  const float dryOf[] = ${table(ages.map(a => a?.dry ?? 1))};${layerOf}
`
  const weathered = `
  #include <color_fragment>
  int kind = int(kindOf[finish] + .5);
  vec3 stains = texture2D(weather, vMapUv * spanOf[finish]).rgb;
  float pool = 0.0, soaked = 0.0;
  ${kinds.map((kind, i) => `if (kind == ${i + 1}) {${weathering[kind]}\n  }`).join(' else ')}
`

  const sheet = make('sheet', .79, layer('float(finish)'))
  surfaceShader(sheet, 'aged', source => '#define MATTE .8\n' + aging + source
    .replace('#include <clipping_planes_fragment>', 'int finish = int(vGloss * 255.0 + .5);\n#include <clipping_planes_fragment>')
    .replace('* normalScale;', '* reliefOf[finish];')
    .replace('#include <color_fragment>', weathered)
    .replace('#include <roughnessmap_fragment>',
      'float roughnessFactor = mix(roughOf[finish] * mix(dryOf[finish], .62, soaked), .07, pool);')
    .replace(reliefDone, 'normal = normalize(mix(normal, nonPerturbedNormal, .93 * pool));'), { weather: { value: weather } })
  if (light) lightSheet(sheet, light)
  else lightTrim(sheet)
  const trim = make('trim', .82, borrows ? layer('vSurface.z * 31.875') : 'floor(vSurface.z * 31.875 + .5)')
  surfaceShader(trim, 'coat', source => layerOf + source.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vGloss;'))
  lightTrim(trim)
  const plain = (name: Extra, options: MeshStandardMaterialParameters) => {
    const material = new MeshStandardMaterial({ vertexColors: true, ...options })
    material.name = name
    return material
  }
  const iron = plain('iron', { roughness: .52, metalness: .55 })
  lightTrim(iron)
  const glaze = plain('glaze', { roughness: .24 })
  lightTrim(glaze)
  const paint = plain('paint', { roughness: .7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
  if (light) lightSheet(paint, light)
  else lightTrim(paint)
  const cloth = plain('cloth', { map: weave, bumpMap: weave, bumpScale: .6, roughness: .96 })
  lightTrim(cloth)
  sway(cloth, breeze)
  const glass = plain('glass', { roughness: .09 })
  const glow = plain('glow', { roughness: 1 })
  const bulb = plain('bulb', { roughness: 1 })
  for (const material of [glow, bulb]) material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 pane;\n' + shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\npane = uv * 2.0 - 1.0;')
    shader.fragmentShader = 'varying vec2 pane;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      totalEmissiveRadiance = diffuseColor.rgb * ${glowStrength.toFixed(1)} * (1.0 - .5 * pane.x * pane.x) * (1.0 - .45 * pane.y * pane.y);
      diffuseColor.rgb = vec3(.04);
    `)
  }
  const skins: Record<string, Skin> = {
    prop, leaf, glaze: { sheet: glaze, trim: glaze, tile: 1 }, cloth: { sheet: cloth, trim: cloth, tile: .55 },
    paint: { sheet: paint, trim: paint, tile: 1 },
    iron: { sheet: iron, trim: iron, tile: 1 }, glass: { sheet: glass, trim: glass, tile: 1 }, glow: { sheet: glow, trim: glow, tile: 1 },
    bulb: { sheet: bulb, trim: bulb, tile: 1 },
  }
  names.forEach((name, layer) => {
    const { rough, tile, board, upright, tint } = finishes[name]
    skins[name] = { sheet, trim, tile, coat: { layer, rough }, ...(board && { board }), ...(upright && { upright }),
      ...(tint !== undefined && { tint }) }
  })
  return skins as SkinsOf<Name>
}
