export interface FullscreenKeyboard {
  lock?(keys: string[]): Promise<void>
  unlock?(): void
}

export async function enterFullscreen(root: Pick<Element, 'requestFullscreen'>, keyboard?: FullscreenKeyboard) {
  // Chromium captures individual keys separately, after entering full screen.
  if (keyboard?.lock && keyboard.unlock) {
    await root.requestFullscreen()
    try {
      await keyboard.lock(['Escape'])
    } catch (error) {
      if (!(error instanceof DOMException)) throw error
      console.warn('Could not capture Escape; use Space to pause', error)
    }
    return
  }

  try {
    await root.requestFullscreen({ keyboardLock: 'browser' })
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'NotSupportedError')) throw error
    console.warn('Full screen keyboard lock unavailable; use Space to pause', error)
    await root.requestFullscreen()
  }
}
