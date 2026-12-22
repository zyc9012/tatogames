import assert from 'node:assert/strict'
import { test } from 'node:test'

import { enterFullscreen } from '../src/ui/fullscreen.ts'

test('an unsupported keyboard mode falls back to ordinary fullscreen, but a denied request is not retried', async t => {
  t.mock.method(console, 'warn', () => {})
  const modes: (FullscreenKeyboardLock | undefined)[] = []
  await enterFullscreen({
    async requestFullscreen(options) {
      modes.push(options?.keyboardLock)
      if (options) throw new DOMException('Keyboard mode unavailable', 'NotSupportedError')
    },
  })
  assert.deepEqual(modes, ['browser', undefined])

  const denied = new DOMException('Fullscreen denied', 'NotAllowedError')
  await assert.rejects(enterFullscreen({
    async requestFullscreen(options) {
      if (options) throw denied
    },
  }), denied)
})

test('separate Escape capture runs only after fullscreen succeeds and may be denied independently', async t => {
  t.mock.method(console, 'warn', () => {})
  const requests: string[][] = []
  const denied = new DOMException('Permission denied', 'NotAllowedError')
  const keyboard = {
    async lock(keys: string[]) {
      requests.push(keys)
      throw denied
    },
    unlock() {},
  }

  await assert.rejects(enterFullscreen({ async requestFullscreen() { throw denied } }, keyboard), denied)
  assert.deepEqual(requests, [])

  await enterFullscreen({ async requestFullscreen() {} }, keyboard)
  assert.deepEqual(requests, [['Escape']])
})
