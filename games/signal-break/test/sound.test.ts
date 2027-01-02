import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import { test, type TestContext } from 'node:test'
import { setImmediate } from 'node:timers/promises'

import { keysDown, plantTime } from '../src/simulation/device.ts'
import { Firearm, firearms, usp } from '../src/simulation/firearm.ts'
import { tick } from '../src/simulation/player.ts'
import { takes } from '../src/sound.ts'

const listener = { position: { x: 0, y: 0, z: 0 }, yaw: 0, eye: { x: 0, y: 1.6, z: 0 } }
const miss = { weapon: 'AK-47', end: { x: 0, y: 1, z: -9 }, marks: [], wounds: [] }
const beep = { signal: 'beep', state: { kind: 'armed' }, position: { x: 0, y: 0, z: -4 } }

// Load a fresh sound module with just enough Web Audio to record which takes start.
async function setup(context: TestContext, download: (name: string) => Promise<object>) {
  const played: string[] = []
  const node = () => ({ gain: {}, pan: {}, frequency: {}, threshold: {}, ratio: {}, connect: (next: object) => next })
  class AudioContext {
    currentTime = 0
    destination = {}
    createGain = node
    createStereoPanner = node
    createBiquadFilter = node
    createDynamicsCompressor = node
    resume = async () => {}
    decodeAudioData = async (name: string) => name
    createBufferSource() {
      const source = { ...node(), buffer: '', playbackRate: {}, start: () => played.push(source.buffer) }
      return source
    }
  }
  const originals = { AudioContext: globalThis.AudioContext, window: globalThis.window, fetch: globalThis.fetch }
  context.after(() => Object.assign(globalThis, originals))
  context.mock.method(console, 'warn', () => {})
  Object.assign(globalThis, {
    AudioContext, window: { AudioContext }, fetch: (url: URL) => download(url.pathname.split('/').at(-1)!.replace('.m4a', '')),
  })
  const module: typeof import('../src/sound.ts') = await import(`../src/sound.ts?${context.name}`)
  return { ...module, played }
}

const arrived = async (name: string) => ({ ok: true, arrayBuffer: async () => name })

test('every take a cue can pick has a recording, and no recording is unused', async () => {
  const files = (await readdir(new URL('../assets/sounds/', import.meta.url))).filter(name => name.endsWith('.m4a'))
  const expected = Object.entries(takes).flatMap(([cue, count]) => Array.from({ length: count }, (_, i) => `${cue}-${i + 1}.m4a`))
  assert.deepEqual(files.sort(), expected.sort())
})

test('a failed download is reported, spares the other sounds and is retried on resume', async t => {
  const requests: string[] = []
  let online = false
  const { sound, gunshot, deviceSound, played } = await setup(t, async name => {
    requests.push(name)
    if (online) return arrived(name)
    if (name === 'beep-1') throw new TypeError('Failed to fetch')
    return name === 'armed-1' ? { ok: false, status: 404 } : arrived(name)
  })
  const failed = t.mock.fn()
  sound(true, failed)
  await setImmediate()
  assert.equal(failed.mock.callCount(), 1)

  // Automatic fire also never repeats a take back to back.
  for (let i = 0; i < 20; i++) gunshot(listener, miss)
  deviceSound(listener, beep)
  assert.equal(played.length, 20)
  assert.ok(played.every((name, i) => /^ak-47-[123]$/.test(name) && name !== played[i - 1]))

  sound(false, failed)
  gunshot(listener, miss)
  assert.equal(played.length, 20)

  online = true
  requests.length = 0
  sound(true, failed)
  await setImmediate()
  deviceSound(listener, beep)
  assert.deepEqual(requests.sort(), ['armed-1', 'beep-1'])
  assert.equal(played.at(-1), 'beep-1')
  assert.equal(failed.mock.callCount(), 1)
})

test('each key of the planter beeps once, and breaking off or disarming adds none', async t => {
  const { sound, deviceSound, played } = await setup(t, arrived)
  sound(true, assert.fail)
  await setImmediate()
  const device = { signal: undefined, state: { kind: 'carried' }, position: beep.position, operator: {}, elapsed: 0 }
  for (let i = 1; i < plantTime / tick; i++) {
    device.elapsed = i * tick
    deviceSound(listener, device)
    assert.equal(played.length, keysDown(device.elapsed))
  }
  assert.deepEqual(played, Array(7).fill('keypad-1'))
  deviceSound(listener, { ...device, operator: undefined, elapsed: 0 })
  for (let i = 1; i < 200; i++) deviceSound(listener, { ...device, state: { kind: 'armed' }, elapsed: i * tick })
  assert.equal(played.length, 7)
})

test('reload sounds play once each in order, and a chambered pistol keeps its slide shut', async t => {
  const { sound, magazine, played } = await setup(t, arrived)
  sound(true, assert.fail)
  await setImmediate()

  const reload = (gun: Firearm) => {
    played.length = 0
    let previous = 0
    for (let time = gun.spec.reloadTime; time > 0; time -= tick) {
      magazine(gun, time, previous)
      previous = time
    }
    return played.map(name => name.slice(0, -2))
  }
  const sequence = {
    USP: ['pistol-out', 'pistol-in', 'pistol-slide'], 'Desert Eagle': ['pistol-out', 'pistol-in', 'pistol-slide'],
    'AK-47': ['ak-out', 'ak-in', 'ak-charge'], M4A4: ['m4-out', 'm4-in', 'm4-charge'], AWP: ['awp-out', 'awp-in', 'bolt-open', 'bolt-lock'],
  }
  for (const spec of Object.values(firearms)) {
    const gun = new Firearm(spec)
    gun.ammo = 0
    assert.deepEqual(reload(gun), ['grab', ...sequence[spec.name]], spec.name)
  }

  const chambered = new Firearm(usp)
  chambered.ammo = 1
  assert.deepEqual(reload(chambered), ['grab', 'pistol-out', 'pistol-in'])
})
