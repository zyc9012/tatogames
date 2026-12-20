export type Language = 'en' | 'zh'

const languageKey = 'tatogames.language'
const recentKey = 'tatogames.recent'

function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    console.warn(`Could not read ${key}`, error)
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch (error) {
    if (!(error instanceof DOMException)) throw error
    console.warn(`Could not save ${key}`, error)
    return false
  }
}

export function preferredLanguage(fallback: Language = navigator.language.startsWith('zh') ? 'zh' : 'en'): Language {
  const value = read(languageKey)
  if (value === 'en' || value === 'zh') return value
  if (value !== null) console.warn('Invalid TatoGames language preference.')
  return fallback
}

export function setLanguage(language: Language) {
  return write(languageKey, language)
}

export function recentGames(): string[] {
  const raw = read(recentKey)
  if (raw === null) return []

  try {
    const ids: unknown = JSON.parse(raw)
    if (Array.isArray(ids) && ids.every(id => typeof id === 'string')) return ids
    console.warn('Invalid TatoGames play history.')
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    console.warn('Could not read TatoGames play history', error)
  }

  return []
}

// Record visits on the game page so direct links and new tabs count too.
export function rememberGame(id: string) {
  const previous = recentGames().filter(other => other !== id)
  return write(recentKey, JSON.stringify([id, ...previous].slice(0, 12)))
}
