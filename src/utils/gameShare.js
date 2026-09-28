import {
  formatGameDate,
  formatGameTime
} from './formatDateTime.js'

const MAX_GAME_ID_LENGTH = 200

export function normalizeGameId(value) {
  if (typeof value !== 'string') {
    return null
  }

  const gameId = value.trim()

  if (
    !gameId
    || gameId.length > MAX_GAME_ID_LENGTH
    || /[\u0000-\u001f\u007f]/.test(gameId)
  ) {
    return null
  }

  return gameId
}

export function getDirectLinkGameId(search = '') {
  try {
    return normalizeGameId(new URLSearchParams(search).get('game'))
  } catch {
    return null
  }
}

export function createGameShareLink(gameId, currentUrl) {
  const normalizedGameId = normalizeGameId(String(gameId ?? ''))

  if (!normalizedGameId) {
    throw new Error('Für dieses Spiel kann kein Direktlink erstellt werden.')
  }

  const link = new URL(currentUrl)
  link.search = ''
  link.hash = ''
  link.searchParams.set('game', normalizedGameId)

  return link.toString()
}

export function createGameShareText({ game, team, link }) {
  const teamName = team?.name?.trim() || 'TVH'
  const opponent = game?.opponent?.trim() || 'Gegner'

  return [
    'TVH Heimspiel',
    `${teamName} – ${opponent}`,
    `${formatGameDate(game?.start_time)} · ${formatGameTime(game?.start_time)}`,
    'Helferdienste ansehen:',
    link
  ].join('\n')
}

export function createGameShareData({ game, team, currentUrl }) {
  const link = createGameShareLink(game?.id, currentUrl)

  return {
    title: 'TVH Heimspiel',
    text: createGameShareText({ game, team, link }),
    url: link
  }
}

export async function shareGame({
  game,
  team,
  currentUrl,
  navigatorObject = globalThis.navigator,
  documentObject = globalThis.document
}) {
  const shareData = createGameShareData({ game, team, currentUrl })

  if (typeof navigatorObject?.share === 'function') {
    try {
      await navigatorObject.share(shareData)
      return { ok: true, method: 'share', message: 'Spiel geteilt' }
    } catch (error) {
      if (error?.name === 'AbortError') {
        return { ok: false, method: 'cancelled', message: '' }
      }
    }
  }

  const copied = await copyTextToClipboard(
    shareData.url,
    navigatorObject,
    documentObject
  )

  return copied
    ? { ok: true, method: 'clipboard', message: 'Link kopiert' }
    : {
      ok: false,
      method: 'unavailable',
      message: 'Der Link konnte nicht kopiert werden.'
    }
}

export async function copyTextToClipboard(
  text,
  navigatorObject = globalThis.navigator,
  documentObject = globalThis.document
) {
  if (typeof navigatorObject?.clipboard?.writeText === 'function') {
    try {
      await navigatorObject.clipboard.writeText(text)
      return true
    } catch {
      // Der DOM-Fallback bleibt auch bei einer gesperrten Clipboard API nutzbar.
    }
  }

  if (
    !documentObject?.body
    || typeof documentObject.createElement !== 'function'
    || typeof documentObject.execCommand !== 'function'
  ) {
    return false
  }

  const textArea = documentObject.createElement('textarea')
  textArea.value = text
  textArea.setAttribute('readonly', '')
  textArea.style.position = 'fixed'
  textArea.style.opacity = '0'
  documentObject.body.appendChild(textArea)
  textArea.select()
  textArea.setSelectionRange(0, textArea.value.length)

  try {
    return documentObject.execCommand('copy') === true
  } catch {
    return false
  } finally {
    textArea.remove()
  }
}

export function findDirectLinkGame(games, gameId) {
  const normalizedGameId = normalizeGameId(gameId)

  if (!normalizedGameId) {
    return null
  }

  return (Array.isArray(games) ? games : []).find(
    game => String(game?.id) === normalizedGameId
  ) ?? null
}

export function includeDirectLinkGame({
  filteredGames,
  games,
  gameId,
  enabled = true
}) {
  const visibleGames = Array.isArray(filteredGames) ? filteredGames : []

  if (!enabled) {
    return visibleGames
  }

  const targetGame = findDirectLinkGame(games, gameId)

  if (
    !targetGame
    || visibleGames.some(game => String(game?.id) === String(targetGame.id))
  ) {
    return visibleGames
  }

  return [...visibleGames, targetGame].sort(compareGamesByStartTime)
}

export function createGameElementId(gameId) {
  const normalizedGameId = normalizeGameId(String(gameId ?? ''))

  if (!normalizedGameId) {
    return 'game-unknown'
  }

  const encodedId = [...normalizedGameId]
    .map(character => character.codePointAt(0).toString(16))
    .join('-')

  return `game-${encodedId}`
}

function compareGamesByStartTime(firstGame, secondGame) {
  const firstStart = new Date(firstGame?.start_time).getTime()
  const secondStart = new Date(secondGame?.start_time).getTime()

  if (Number.isNaN(firstStart) && Number.isNaN(secondStart)) {
    return String(firstGame?.id ?? '').localeCompare(String(secondGame?.id ?? ''))
  }
  if (Number.isNaN(firstStart)) return 1
  if (Number.isNaN(secondStart)) return -1
  if (firstStart !== secondStart) return firstStart - secondStart

  return String(firstGame?.id ?? '').localeCompare(String(secondGame?.id ?? ''))
}
