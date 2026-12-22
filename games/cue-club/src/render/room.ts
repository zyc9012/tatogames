import {
  BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshPhongMaterial,
  PlaneGeometry, SphereGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

import { grain, random, texture } from './materials.ts'
import { batchProps, freezeProps } from './props.ts'

type Context = CanvasRenderingContext2D

function glow(ctx: Context, x: number, y: number, radius: number, color: string) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = gradient
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
}

function panel(ctx: Context, x: number, y: number, width: number, height: number, trim: string, core: string) {
  ctx.fillStyle = '#0e0806'
  ctx.fillRect(x, y, width, height)
  ctx.fillStyle = trim
  ctx.fillRect(x + 3, y + 3, width - 6, height - 6)
  ctx.fillStyle = '#1c100b'
  ctx.fillRect(x + 6, y + 6, width - 12, height - 12)
  ctx.fillStyle = core
  ctx.fillRect(x + 11, y + 11, width - 22, height - 22)
  ctx.fillStyle = '#ffdfa729'
  ctx.fillRect(x + 10, y + height - 10, width - 20, 2)
}

function landscape(ctx: Context, x: number, y: number, seed: number) {
  const rand = random(seed)
  ctx.save()
  ctx.translate(x, y)
  ctx.shadowColor = '#0e0604bd'
  ctx.shadowBlur = 17
  ctx.shadowOffsetY = 15
  panel(ctx, -197, -127, 394, 254, '#aa7436', '#e2b168')
  ctx.shadowColor = 'transparent'
  ctx.beginPath()
  ctx.rect(-176, -106, 352, 212)
  ctx.clip()

  const sky = ctx.createLinearGradient(0, -106, 0, 106)
  sky.addColorStop(0, '#244052')
  sky.addColorStop(0.53, '#efb073')
  sky.addColorStop(0.6, '#7e8d8d')
  sky.addColorStop(1, '#1e3042')
  ctx.fillStyle = sky
  ctx.fillRect(-176, -106, 352, 212)
  ctx.fillStyle = '#ffe1a0'
  ctx.beginPath()
  ctx.arc(rand() * 178 - 89, -24, 21, 0, 2 * Math.PI)
  ctx.fill()

  for (let layer = 0; layer < 4; layer++) {
    ctx.fillStyle = ['#865953', '#543941', '#24313d', '#142128'][layer]!
    const phase = rand() * 6
    ctx.beginPath()
    ctx.moveTo(-180, 25)

    for (let u = -180; u < 182; u += 2) {
      const rise = Math.abs(u) * 0.32 + 11 * Math.sin(u * 0.064 + phase)
      ctx.lineTo(u, 2 + layer * 13 - rise - rand() * 7)
    }

    ctx.lineTo(180, 25)
    ctx.fill()
  }

  for (let i = 0; i < 220; i++) {
    const v = rand() * 80
    ctx.fillStyle = i % 3 ? '#efb16e99' : '#203343af'
    ctx.fillRect(rand() * 380 - 190, 26 + v, 3 + rand() * 28, 0.4 + rand() * 2)
  }

  ctx.restore()
}

function books(ctx: Context, x: number) {
  const rand = random(730 + x)
  panel(ctx, x, 320, 416, 880, '#7c4935', '#341913')

  for (let row = 0; row < 5; row++) {
    const y = 483 + row * 125
    ctx.fillStyle = '#110b0c'
    ctx.fillRect(x + 22, y - 117, 372, 117)

    for (let left = x + 24; left < x + 368;) {
      const width = 12 + Math.floor(rand() * 19)
      const height = 66 + Math.floor(rand() * 40)
      ctx.fillStyle = ['#803728', '#263d3e', '#56332b', '#603d24', '#262a38'][Math.floor(rand() * 5)]!
      ctx.fillRect(left, y - height, width - 1, height)
      ctx.fillStyle = '#f6cf8175'

      for (const top of [y - height + 6, y - 11, y - 7]) ctx.fillRect(left + 1, top, width - 3, 2)
      ctx.fillStyle = '#0005'
      ctx.fillRect(left, y - height, 4, height)
      left += width
    }
  }
}

// Paint the static joinery and pools of lamplight once, rather than drawing
// hundreds of small objects and shadow-casting lights beyond the table.
function wallMap(side: boolean) {
  return texture(3072, 1280, ctx => {
    ctx.fillStyle = '#712e26'
    ctx.fillRect(0, 0, 3072, 1280)
    ctx.strokeStyle = '#ffcb6b16'
    ctx.lineWidth = 1.5

    for (let y = 0; y < 890; y += 38) {
      for (let x = 0; x < 3072; x += 24) {
        ctx.beginPath()
        ctx.moveTo(x, y - 18)
        ctx.quadraticCurveTo(x + 24, y, x, y + 18)
        ctx.quadraticCurveTo(x - 24, y, x, y - 18)
        ctx.stroke()
      }
    }

    ctx.fillStyle = '#311813'
    ctx.fillRect(0, 876, 3072, 404)
    for (let i = 0; i < 18; i++) {
      panel(ctx, i * 171 + 6, 913, 157, 307, '#673624', '#391f19')
    }

    for (const y of [95, 835, 869, 893, 1223]) {
      ctx.fillStyle = '#180e0d'
      ctx.fillRect(0, y, 3072, 18)
      ctx.fillStyle = '#8d5030'
      ctx.fillRect(0, y, 3072, 4)
      ctx.fillStyle = '#dfa752'
      if (y === 869) ctx.fillRect(0, y + 8, 3072, 2)
    }

    for (const x of [120, 844, 2228, 2952]) {
      panel(ctx, x - 56, 108, 112, 1142, '#6b3926', '#402218')
      for (let i = -2; i <= 2; i++) {
        ctx.fillStyle = '#b97a4b66'
        ctx.fillRect(x + i * 14, 120, 3, 1104)
      }
    }

    for (const x of [482, 2590]) {
      if (side) books(ctx, x - 208)
      else landscape(ctx, x, 620, x)
    }

    if (!side) landscape(ctx, 1536, 616, 96)
    for (const x of [1080, 1992]) {
      glow(ctx, x, 733, 366, '#ffb12cb3')
      glow(ctx, x, 783, 167, '#ffc353b8')
    }

    if (!side) glow(ctx, 1536, 865, 223, '#ffb14770')
    for (const x of [0, 3072]) glow(ctx, x, 782, 692, '#090508dc')
    const shade = ctx.createLinearGradient(0, 0, 0, 1280)
    shade.addColorStop(0, '#040406fa')
    shade.addColorStop(0.43, '#16090b32')
    shade.addColorStop(0.71, '#09050808')
    shade.addColorStop(1, '#080307d9')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 3072, 1280)
    grain(ctx, 14)
  })
}

function upholstery() {
  const map = texture(512, 512, ctx => {
    ctx.fillStyle = '#621e16'
    ctx.fillRect(0, 0, 512, 512)

    for (let i = 0; i < 10; i++) {
      const x = i * 51.2
      const roll = ctx.createLinearGradient(x, 0, x + 51.2, 0)
      roll.addColorStop(0, '#360e0d')
      roll.addColorStop(0.06, '#5d1c17')
      roll.addColorStop(0.28, '#a4422e')
      roll.addColorStop(0.72, '#8e3124')
      roll.addColorStop(1, '#401311')
      ctx.fillStyle = roll
      ctx.fillRect(x, 0, 51.2, 512)
    }

    for (let i = 0; i < 5; i++) glow(ctx, 67 + i * 94, 114, 36, '#1c0705b4')

    const fade = ctx.createLinearGradient(0, 0, 0, 512)
    fade.addColorStop(0, '#ffbd6b44')
    fade.addColorStop(0.24, '#11040700')
    fade.addColorStop(0.8, '#110407ad')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 512, 512)
    grain(ctx, 19)
  })

  return new MeshPhongMaterial({ map, specular: 0x98604b, shininess: 36 })
}

function lampShade() {
  const map = texture(512, 192, ctx => {
    const light = ctx.createLinearGradient(0, 0, 0, 192)
    light.addColorStop(0, '#a95220')
    light.addColorStop(0.05, '#e99c42')
    light.addColorStop(0.44, '#fff5b7')
    light.addColorStop(0.72, '#ffe897')
    light.addColorStop(0.98, '#e8a344')
    light.addColorStop(1, '#753417')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, 512, 192)
    ctx.fillStyle = '#b855172e'
    for (let i = 0; i < 512; i += 8) ctx.fillRect(i, 0, 2, 192)
    grain(ctx, 12)
  })

  return new MeshBasicMaterial({ map })
}

const unit = new BoxGeometry()
const sphere = new SphereGeometry(1, 20, 12)
const cylinder = new CylinderGeometry(1, 1, 1, 28)
const pad = new RoundedBoxGeometry(1, 1, 1, 3, 0.16)
const brass = new MeshPhongMaterial({ color: 0xaa6d2d, specular: 0xffda82, shininess: 28 })
const oak = new MeshPhongMaterial({ color: 0x442017, specular: 0x9a684b, shininess: 62 })
const leather = new MeshPhongMaterial({ color: 0x842b1c, specular: 0x8e5444, shininess: 25 })

function fixtures(side: boolean, fabric: MeshPhongMaterial, silk: MeshBasicMaterial) {
  const group = new Group()

  function piece(geometry: BoxGeometry | SphereGeometry | CylinderGeometry, material: MeshPhongMaterial | MeshBasicMaterial,
    x: number, y: number, z: number, width: number, height: number, depth: number) {
    const mesh = new Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.scale.set(width, height, depth)
    group.add(mesh)
    return mesh
  }

  piece(unit, oak, 0, 0.175, 0.03, 7.68, 0.04, 0.065)
  piece(unit, brass, 0, 0.159, 0.06, 7.68, 0.005, 0.01)

  for (const direction of [-1, 1]) {
    const x = direction * 1.14
    piece(unit, brass, x, 0.4, 0.045, 0.076, 0.32, 0.05)
    piece(cylinder, brass, x, 0.365, 0.13, 0.022, 0.22, 0.022).rotation.x = Math.PI / 2
    piece(cylinder, brass, x, 0.464, 0.218, 0.022, 0.234, 0.022)
    piece(cylinder, silk, x, 0.618, 0.218, 0.098, 0.25, 0.098)
    for (const y of [0.49, 0.746]) piece(cylinder, brass, x, y, 0.218, 0.106, 0.019, 0.106)

    const chair = direction * (side ? 1.56 : 0.89)
    piece(pad, oak, chair, -0.074, 0.244, 0.825, 1.03, 0.205)
    piece(pad, fabric, chair, -0.062, 0.345, 0.76, 0.932, 0.16)
    piece(pad, leather, chair, -0.365, 0.645, 0.75, 0.2, 0.71)

    for (const edge of [-1, 1]) {
      piece(pad, oak, chair + edge * 0.413, -0.233, 0.588, 0.096, 0.544, 0.77)
      piece(pad, leather, chair + edge * 0.413, 0.052, 0.61, 0.123, 0.087, 0.817)
      piece(unit, oak, chair + edge * 0.317, -0.615, 0.93, 0.085, 0.39, 0.085)
    }

    for (let i = -2; i <= 2; i++) {
      piece(sphere, brass, chair + i * 0.14, 0.196, 0.428, 0.012, 0.012, 0.006)
    }
  }

  if (side) {
    for (const y of [-0.39, 0.78]) piece(unit, oak, 0, y, 0.12, 1.13, 0.075, 0.17)
    const maple = new MeshPhongMaterial({ color: 0xd6a973 })

    for (let i = -4; i <= 4; i++) {
      piece(cylinder, maple, i * 0.11, 0.326, 0.14, 0.013, 1.43, 0.013)
      piece(cylinder, oak, i * 0.11, -0.136, 0.14, 0.018, 0.42, 0.018)
    }
  } else {
    piece(cylinder, oak, 0, -0.077, 0.7, 0.349, 0.049, 0.349)
    piece(cylinder, brass, 0, -0.108, 0.7, 0.34, 0.014, 0.34)
    piece(cylinder, oak, 0, -0.46, 0.7, 0.089, 0.7, 0.089)
    piece(cylinder, brass, 0, -0.036, 0.7, 0.123, 0.04, 0.123)
    piece(cylinder, brass, 0, 0.119, 0.7, 0.022, 0.29, 0.022)
    piece(new CylinderGeometry(0.11, 0.204, 0.244, 48), silk, 0, 0.278, 0.7, 1, 1, 1)
    piece(cylinder, brass, 0, 0.157, 0.7, 0.205, 0.008, 0.205)
    piece(cylinder, brass, 0, 0.397, 0.7, 0.112, 0.008, 0.112)
    piece(sphere, brass, 0, 0.409, 0.7, 0.023, 0.023, 0.023)
  }

  return batchProps(group)
}

export function room() {
  const hall = new Group()
  const fabric = upholstery()
  const silk = lampShade()

  for (const side of [false, true]) {
    const wall = fixtures(side, fabric, silk)
    const mesh = new Mesh(new PlaneGeometry(7.68, 3.2), new MeshBasicMaterial({ map: wallMap(side) }))
    mesh.position.y = 0.8
    wall.add(mesh)

    const angle = side ? Math.PI / 2 : 0
    wall.rotation.y = angle
    wall.position.set(side ? -3.84 : 0, 0, side ? 0 : -3.84)

    const opposite = wall.clone()
    opposite.rotation.y += Math.PI
    opposite.position.negate()
    hall.add(wall, opposite)
  }

  const carpet = texture(1024, 1024, ctx => {
    ctx.fillStyle = '#361c20'
    ctx.fillRect(0, 0, 1024, 1024)
    ctx.strokeStyle = '#543029'
    ctx.lineWidth = 1

    for (let i = -1024; i < 1024; i += 24) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i + 1024, 1024)
      ctx.moveTo(i, 1024)
      ctx.lineTo(i + 1024, 0)
      ctx.stroke()
    }

    for (const n of [0, 4, 12, 17, 26]) ctx.strokeRect(329 - n, 244 - n, 366 + 2 * n, 536 + 2 * n)
    ctx.save()
    ctx.translate(512, 512)
    ctx.scale(0.64, 1)
    glow(ctx, 0, 0, 375, '#02020afa')
    glow(ctx, 0, 0, 285, '#020208fa')
    ctx.restore()
    grain(ctx, 12)
  })

  const floor = new Mesh(new PlaneGeometry(7.68, 7.68), new MeshBasicMaterial({ map: carpet }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.8
  hall.add(floor)

  return freezeProps(hall)
}
