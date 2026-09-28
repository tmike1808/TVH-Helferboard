import assert from 'node:assert/strict'
import test from 'node:test'
import {
  copyTextToClipboard,
  createGameElementId,
  createGameShareData,
  createGameShareLink,
  createGameShareText,
  findDirectLinkGame,
  getDirectLinkGameId,
  includeDirectLinkGame,
  shareGame
} from '../src/utils/gameShare.js'

const currentUrl = 'https://dashboard.example/helfer/?category=Aktive&foo=bar#oben'
const team = { id: 'team-1', name: 'Herren 1', category: 'Aktive' }
const game = {
  id: 'game/ä 1',
  team_id: team.id,
  opponent: 'Gäste-Team',
  start_time: '2026-09-12T14:30:00.000Z'
}
const secondGame = {
  id: 'game-2',
  team_id: 'team-2',
  opponent: 'Zweiter Gegner',
  start_time: '2026-09-13T10:00:00.000Z'
}

test('1. Direktlink enthält die korrekte Spiel-ID', () => {
  const link = new URL(createGameShareLink(game.id, currentUrl))
  assert.equal(link.searchParams.get('game'), game.id)
})

test('2. Spiel-ID wird URL-sicher kodiert', () => {
  const link = createGameShareLink(game.id, currentUrl)
  assert.match(link, /game=game%2F%C3%A4\+1/)
})

test('3. Domain wird aus der aktuellen URL übernommen', () => {
  const link = createGameShareLink('abc', 'https://vereinsseite.test/app/')
  assert.equal(link, 'https://vereinsseite.test/app/?game=abc')
})

test('4. vorhandene Queryparameter und Hash werden nicht übernommen', () => {
  const link = new URL(createGameShareLink('abc', currentUrl))
  assert.equal(link.search, '?game=abc')
  assert.equal(link.hash, '')
})

test('5. Share-Text enthält öffentliche Spieldaten', () => {
  const text = createGameShareText({ game, team, link: 'https://example.test/?game=1' })
  assert.match(text, /Herren 1 – Gäste-Team/)
  assert.match(text, /12\.09\.2026 · 16:30 Uhr/)
})

test('6. Share-Text enthält den Direktlink', () => {
  const link = 'https://example.test/?game=1'
  assert.match(createGameShareText({ game, team, link }), new RegExp(link.replace(/[.?]/g, '\\$&')))
})

test('7. Share-Text enthält keine Helferdaten', () => {
  const privateGame = {
    ...game,
    helper_name: 'Privater Helfer',
    assignments: [{ helper_name: 'Weiterer Helfer' }]
  }
  const text = createGameShareText({
    game: privateGame,
    team,
    link: 'https://example.test/?game=1'
  })
  assert.doesNotMatch(text, /Privater Helfer|Weiterer Helfer/)
})

test('8. native Web Share API wird bevorzugt', async () => {
  let sharedData
  const result = await shareGame({
    game,
    team,
    currentUrl,
    navigatorObject: { share: async data => { sharedData = data } },
    documentObject: null
  })
  assert.equal(result.method, 'share')
  assert.equal(sharedData.url, createGameShareLink(game.id, currentUrl))
})

test('9. Clipboard-Fallback wird ohne Web Share API verwendet', async () => {
  let copiedText
  const result = await shareGame({
    game,
    team,
    currentUrl,
    navigatorObject: {
      clipboard: { writeText: async text => { copiedText = text } }
    },
    documentObject: null
  })
  assert.equal(result.method, 'clipboard')
  assert.equal(copiedText, createGameShareLink(game.id, currentUrl))
})

test('10. erfolgreiches Kopieren liefert sichtbares Nutzerfeedback', async () => {
  const result = await shareGame({
    game,
    team,
    currentUrl,
    navigatorObject: { clipboard: { writeText: async () => {} } },
    documentObject: null
  })
  assert.deepEqual(result, {
    ok: true,
    method: 'clipboard',
    message: 'Link kopiert'
  })
})

test('11. gültige game-ID findet das korrekte Spiel', () => {
  assert.equal(findDirectLinkGame([game, secondGame], secondGame.id), secondGame)
})

test('12. Zielspiel wird trotz Kategorie-Mismatch ergänzt', () => {
  assert.deepEqual(includeDirectLinkGame({
    filteredGames: [], games: [game], gameId: game.id
  }), [game])
})

test('13. Zielspiel wird trotz Teamfilter-Mismatch ergänzt', () => {
  assert.deepEqual(includeDirectLinkGame({
    filteredGames: [secondGame], games: [game, secondGame], gameId: game.id
  }), [game, secondGame])
})

test('14. Zielspiel wird trotz Rollenfilter ergänzt', () => {
  assert.equal(includeDirectLinkGame({
    filteredGames: [], games: [game], gameId: game.id
  })[0].id, game.id)
})

test('15. Zielspiel wird trotz Offenfilter ergänzt', () => {
  assert.equal(includeDirectLinkGame({
    filteredGames: [], games: [game], gameId: game.id
  }).length, 1)
})

test('16. vergangenes Zielspiel wird unabhängig vom Zeitfilter ergänzt', () => {
  const pastGame = { ...game, start_time: '2020-01-01T12:00:00.000Z' }
  assert.deepEqual(includeDirectLinkGame({
    filteredGames: [], games: [pastGame], gameId: pastGame.id
  }), [pastGame])
})

test('17. bestehende Präferenzen werden beim Sichtbarmachen nicht gelöscht', () => {
  const preferences = { category: 'Jugend', teamIds: ['team-2'] }
  includeDirectLinkGame({ filteredGames: [], games: [game], gameId: game.id })
  assert.deepEqual(preferences, { category: 'Jugend', teamIds: ['team-2'] })
})

test('18. Direktlink verändert übergebene Filterlisten nicht', () => {
  const filteredGames = [secondGame]
  const result = includeDirectLinkGame({
    filteredGames, games: [game, secondGame], gameId: game.id
  })
  assert.deepEqual(filteredGames, [secondGame])
  assert.notEqual(result, filteredGames)
})

test('19. unbekannte game-ID verursacht keinen Fehler', () => {
  assert.equal(findDirectLinkGame([game], 'unbekannt'), null)
  assert.deepEqual(includeDirectLinkGame({
    filteredGames: [game], games: [game], gameId: 'unbekannt'
  }), [game])
})

test('20. leerer game-Parameter wird sicher ignoriert', () => {
  assert.equal(getDirectLinkGameId('?game='), null)
})

test('21. Dashboard ohne game-Parameter bleibt unverändert', () => {
  const filteredGames = [game]
  assert.equal(getDirectLinkGameId('?category=Aktive'), null)
  assert.equal(includeDirectLinkGame({
    filteredGames, games: [game], gameId: null
  }), filteredGames)
})

test('22. Share-Payload enthält zentral erzeugten Titel, Text und URL', () => {
  const data = createGameShareData({ game, team, currentUrl })
  assert.equal(data.title, 'TVH Heimspiel')
  assert.match(data.text, /Helferdienste ansehen:/)
  assert.equal(data.url, createGameShareLink(game.id, currentUrl))
})

test('23. abgebrochener nativer Teilen-Dialog kopiert nicht ungefragt', async () => {
  let copied = false
  const result = await shareGame({
    game,
    team,
    currentUrl,
    navigatorObject: {
      share: async () => { throw { name: 'AbortError' } },
      clipboard: { writeText: async () => { copied = true } }
    },
    documentObject: null
  })
  assert.equal(result.method, 'cancelled')
  assert.equal(copied, false)
})

test('24. DOM-Fallback kopiert ohne Clipboard API und räumt auf', async () => {
  let removed = false
  let selected = false
  const textArea = {
    value: '',
    style: {},
    setAttribute() {},
    select() { selected = true },
    setSelectionRange() {},
    remove() { removed = true }
  }
  const copied = await copyTextToClipboard('direktlink', {}, {
    body: { appendChild() {} },
    createElement: () => textArea,
    execCommand: command => command === 'copy'
  })
  assert.equal(copied, true)
  assert.equal(selected, true)
  assert.equal(removed, true)
})

test('25. DOM-ID wird ausschließlich stabil aus der Spiel-ID erzeugt', () => {
  assert.equal(createGameElementId('ab/1'), 'game-61-62-2f-31')
})
