
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useDashboardStore } from './store/useDashboardStore'
import { createMatchdayGroups } from './utils/matchdays'
import {
  createGameElementId,
  findDirectLinkGame,
  getDirectLinkGameId,
  includeDirectLinkGame
} from './utils/gameShare'

import Sidebar from './components/Sidebar'
import Topbar from './components/Topbar'
import KPISection from './components/KPISection'
import FilterBar from './components/FilterBar'
import MatchdayCalendar from './components/MatchdayCalendar'
import MatchCard from './components/MatchCard'
import AdminGameImportPage from './pages/AdminGameImportPage'
import AdminGamesPage from './pages/AdminGamesPage'
import AdminLoginPage from './pages/AdminLoginPage'
import EventPage from './pages/EventPage'
import { useAdminAuth } from './hooks/useAdminAuth'
import { DECKERT_CUP_SLUG } from './domain/deckertCup'

const AdminEventPage = lazy(() => import('./pages/AdminEventPage'))

export default function App() {

  const [eventSlug, setEventSlug] = useState(() => {
    if (typeof window === 'undefined') return null
    return new URLSearchParams(window.location.search).get('event')
  })
  const [activePage, setActivePage] = useState(() => {
    const adminSlug = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('admin')
    return adminSlug === DECKERT_CUP_SLUG ? 'admin-events' : eventSlug ? 'event' : 'dashboard'
  })
  const [directLinkGameId] = useState(() => (
    typeof window === 'undefined'
      ? null
      : getDirectLinkGameId(window.location.search)
  ))
  const [dashboardLoadComplete, setDashboardLoadComplete] = useState(false)
  const [directLinkOverrideActive, setDirectLinkOverrideActive] = useState(
    Boolean(directLinkGameId)
  )
  const [highlightedGameId, setHighlightedGameId] = useState(null)
  const navigatedGameIdRef = useRef(null)
  const directLinkFilterBaselineRef = useRef(null)
  const {
    session,
    isAdmin,
    managedEventSlugs,
    hasManagementAccess,
    loading: authLoading,
    error: authError,
    login,
    logout
  } = useAdminAuth()

  const {
    games,
    showPastGames,
    selectedCategory,
    selectedTeamIds,
    selectedMatchdayIds,
    selectedRoleNames,
    openSelectedRolesOnly,
    loadData,
    getFilteredGames
  } = useDashboardStore()

  useEffect(() => {
    if (activePage !== 'dashboard') {
      return
    }

    let active = true
    setDashboardLoadComplete(false)

    loadData()
      .catch(error => {
        console.error('Dashboard-Daten konnten nicht geladen werden.', error)
      })
      .finally(() => {
        if (active) {
          setDashboardLoadComplete(true)
        }
      })

    return () => {
      active = false
    }
  }, [activePage, loadData])

  const filteredGames = getFilteredGames()
  const targetGame = findDirectLinkGame(games, directLinkGameId)
  const visibleGames = includeDirectLinkGame({
    filteredGames,
    games,
    gameId: directLinkGameId,
    enabled: directLinkOverrideActive
  })
  const matchdayGroups = createMatchdayGroups(visibleGames, games)
  const filterSignature = JSON.stringify({
    selectedCategory,
    selectedTeamIds,
    showPastGames,
    selectedMatchdayIds,
    selectedRoleNames,
    openSelectedRolesOnly
  })

  useEffect(() => {
    if (
      activePage !== 'dashboard'
      || !dashboardLoadComplete
      || !targetGame
      || navigatedGameIdRef.current === directLinkGameId
    ) {
      return undefined
    }

    navigatedGameIdRef.current = directLinkGameId
    directLinkFilterBaselineRef.current = filterSignature
    setHighlightedGameId(directLinkGameId)

    const frameId = window.requestAnimationFrame(() => {
      const target = document.getElementById(
        createGameElementId(directLinkGameId)
      )
      const reduceMotion = window.matchMedia?.(
        '(prefers-reduced-motion: reduce)'
      ).matches

      target?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'center'
      })
    })
    const highlightTimerId = window.setTimeout(() => {
      setHighlightedGameId(null)
    }, 3500)

    return () => {
      window.cancelAnimationFrame(frameId)
      window.clearTimeout(highlightTimerId)
    }
  }, [
    activePage,
    dashboardLoadComplete,
    directLinkGameId,
    filterSignature,
    targetGame
  ])

  useEffect(() => {
    const baseline = directLinkFilterBaselineRef.current

    if (baseline && filterSignature !== baseline) {
      directLinkFilterBaselineRef.current = null
      setDirectLinkOverrideActive(false)
    }
  }, [filterSignature])

  function navigate(page, requestedEventSlug) {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)

      if (page === 'event') {
        const nextSlug = requestedEventSlug || eventSlug || DECKERT_CUP_SLUG
        setEventSlug(nextSlug)
        url.searchParams.set('event', nextSlug)
        url.searchParams.delete('game')
      } else if (activePage === 'event') {
        url.searchParams.delete('event')
      }

      if (page === 'admin-events') url.searchParams.set('admin', DECKERT_CUP_SLUG)
      else if (activePage === 'admin-events') url.searchParams.delete('admin')

      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
    }
    setActivePage(page)
  }

  async function handleLogout() {
    navigate('dashboard')
    await logout()
  }

  function renderAdminPage() {
    if (authLoading) {
      return (
        <section>
          <Topbar
            title="Adminbereich"
            subtitle="Berechtigung wird geprüft"
          />
          <div
            className="rounded-3xl border border-slate-200 bg-white p-8 text-slate-600 shadow-sm"
            role="status"
          >
            Adminzugriff wird geprüft …
          </div>
        </section>
      )
    }

    const canAccessCurrentAdminPage = activePage === 'admin-events'
      ? isAdmin || managedEventSlugs.includes(DECKERT_CUP_SLUG)
      : isAdmin

    if (!canAccessCurrentAdminPage) {
      return (
        <AdminLoginPage
          loading={authLoading}
          authError={authError}
          onLogin={login}
          onBack={() => navigate('dashboard')}
        />
      )
    }

    if (activePage === 'admin-game-import') return <AdminGameImportPage />
    if (activePage === 'admin-events') return (
      <Suspense fallback={<div className="rounded-3xl bg-white p-8 shadow-sm" role="status">Veranstaltungsverwaltung wird geladen …</div>}>
        <AdminEventPage key={session?.user.id} />
      </Suspense>
    )
    return <AdminGamesPage />
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[280px_minmax(0,1fr)]">

      <Sidebar
        activePage={activePage}
        isAdmin={isAdmin}
        hasManagementAccess={hasManagementAccess}
        canManageEvents={isAdmin || managedEventSlugs.includes(DECKERT_CUP_SLUG)}
        authLoading={authLoading}
        eventAvailable
        onNavigate={navigate}
        onLogout={handleLogout}
      />

      <main className="w-full min-w-0 max-w-full p-3 sm:p-6 lg:p-7">

        {['admin-games', 'admin-game-import', 'admin-events'].includes(activePage) ? (
          renderAdminPage()
        ) : activePage === 'event' ? (
          <EventPage
            slug={eventSlug || DECKERT_CUP_SLUG}
            onBack={() => navigate('dashboard')}
          />
        ) : (
          <>
            <Topbar />

            <KPISection />

            <FilterBar />

            <MatchdayCalendar onOpenEvent={slug => navigate('event', slug)} />

            {dashboardLoadComplete && directLinkGameId && !targetGame && (
              <div
                className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 font-semibold text-amber-900"
                role="status"
              >
                Das verlinkte Spiel wurde nicht gefunden.
              </div>
            )}

            <div className="space-y-8">
              {visibleGames.length > 0 ? (
                matchdayGroups.map(group => (
                  <section
                    key={group.id}
                    aria-labelledby={`matchday-${group.id}`}
                    className="min-w-0"
                  >
                    <div className="mb-4 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 border-l-4 border-[#8B1E2D] pl-3">
                      <h2
                        id={`matchday-${group.id}`}
                        className="text-lg font-black text-slate-900 sm:text-xl"
                      >
                        Spieltag {group.label}
                      </h2>
                      <span className="text-sm font-semibold text-slate-500">
                        {group.games.length}{' '}
                        {group.games.length === 1 ? 'Spiel' : 'Spiele'}
                      </span>
                    </div>

                    <div className="space-y-5">
                      {group.games.map(game => (
                        <MatchCard
                          key={game.id}
                          game={game}
                          isDirectLinkTarget={String(game.id) === directLinkGameId}
                          isHighlighted={String(game.id) === highlightedGameId}
                        />
                      ))}
                    </div>
                  </section>
                ))
              ) : (
                <div
                  className="rounded-3xl border border-slate-200 bg-white p-8 text-center font-bold text-slate-600 shadow-sm"
                  role="status"
                >
                  {selectedMatchdayIds.length === 0 && !showPastGames
                    ? 'Keine aktuellen oder kommenden Spiele entsprechen den ausgewählten Filtern.'
                    : 'Keine Spiele entsprechen den ausgewählten Filtern.'}
                </div>
              )}
            </div>
          </>
        )}

      </main>

    </div>
  )
}
