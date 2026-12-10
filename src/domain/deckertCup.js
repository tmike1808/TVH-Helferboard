export const DECKERT_CUP_SLUG = 'deckert-cup'

export const DECKERT_CUP_DATES = Object.freeze({
  setup: '2027-01-15',
  tournament: '2027-01-16'
})

const saleBoundaries = ['09:30', '11:00', '12:30', '14:00', '15:30', '17:00', '18:00']
const popcornBoundaries = ['10:00', '11:30', '13:00', '14:30', '16:00', '17:30', '18:00']

function createWindowShifts({
  service,
  boundaries,
  capacity,
  minimumStaff,
  minimumConfirmed,
  adultSlots = 0,
  participation
}) {
  return boundaries.slice(0, -1).map((startsAt, index) => ({
    service,
    date: DECKERT_CUP_DATES.tournament,
    startsAt,
    endsAt: boundaries[index + 1],
    capacity,
    minimumStaff,
    minimumConfirmed,
    adultSlots,
    participation
  }))
}

export const DECKERT_CUP_TOURNAMENT_SHIFTS = Object.freeze([
  ...createWindowShifts({
    service: 'Verkauf',
    boundaries: saleBoundaries,
    capacity: 3,
    minimumStaff: 2,
    minimumConfirmed: true,
    adultSlots: 1,
    participation: 'Ab D-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.'
  }),
  ...createWindowShifts({
    service: 'Popcorn-Verkauf',
    boundaries: popcornBoundaries,
    capacity: 2,
    minimumStaff: 2,
    minimumConfirmed: true,
    adultSlots: 1,
    participation: 'Ab E-Jugend. Der Erwachsenenplatz erfordert die Bestätigung „Ich bin volljährig“.'
  }),
  ...Array.from({ length: 8 }, (_, index) => ({
    service: 'Eintritt/Kasse',
    date: DECKERT_CUP_DATES.tournament,
    startsAt: `${String(9 + index).padStart(2, '0')}:00`,
    endsAt: `${String(10 + index).padStart(2, '0')}:00`,
    capacity: 2,
    minimumStaff: index < 3 ? 2 : 1,
    minimumConfirmed: true,
    adultSlots: 0,
    participation: null
  })),
  ...createWindowShifts({
    service: 'Ordner',
    boundaries: popcornBoundaries,
    capacity: 3,
    minimumStaff: 2,
    minimumConfirmed: true,
    participation: null
  }),
  {
    service: 'Aufbau',
    date: DECKERT_CUP_DATES.setup,
    startsAt: '19:00',
    endsAt: null,
    capacity: 10,
    minimumStaff: null,
    minimumConfirmed: false,
    adultSlots: 0,
    participation: 'Ab D-Jugend. Die Endzeit und Mindestbesetzung legt die Einsatzleitung fest.'
  },
  {
    service: 'Aufbau',
    date: DECKERT_CUP_DATES.tournament,
    startsAt: '09:00',
    endsAt: null,
    capacity: 4,
    minimumStaff: null,
    minimumConfirmed: false,
    adultSlots: 0,
    participation: 'Ab D-Jugend. Die Endzeit und Mindestbesetzung legt die Einsatzleitung fest.'
  },
  {
    service: 'Abbau',
    date: DECKERT_CUP_DATES.tournament,
    startsAt: '19:00',
    endsAt: null,
    capacity: 10,
    minimumStaff: null,
    minimumConfirmed: false,
    adultSlots: 0,
    participation: 'Ab D-Jugend. Die Endzeit und Mindestbesetzung legt die Einsatzleitung fest.'
  }
])

export const DECKERT_CUP_MATCHES = Object.freeze(
  Array.from({ length: 6 }, (_, index) => ({
    label: `Begegnung ${index + 1}`,
    status: 'draft',
    roles: [
      { service: 'Wischer', capacity: 2, minimumStaff: 2 },
      { service: 'Zeitnehmer', capacity: 1, minimumStaff: 1 },
      { service: 'Sekretär', capacity: 1, minimumStaff: 1 }
    ]
  }))
)

export const DECKERT_CUP_CAKE_CAPACITY = 15

export function getDeckertCupCapacitySummary() {
  const tournamentCapacity = DECKERT_CUP_TOURNAMENT_SHIFTS.reduce(
    (sum, shift) => sum + shift.capacity,
    0
  )
  const matchCapacity = DECKERT_CUP_MATCHES.reduce(
    (sum, match) => sum + match.roles.reduce(
      (roleSum, role) => roleSum + role.capacity,
      0
    ),
    0
  )

  return {
    tournamentCapacity,
    matchCapacity,
    helperCapacity: tournamentCapacity + matchCapacity,
    cakeCapacity: DECKERT_CUP_CAKE_CAPACITY
  }
}
