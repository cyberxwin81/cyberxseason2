import type { Prize, SpinRecord, RatingRow } from '@/types'
import { schedulePush } from '@/lib/sync'

const PRIZES_KEY = 'cyberx_prizes'
const SPINS_KEY = 'cyberx_spins'

/** Пароли прокрута колеса: пароль → администратор, который его ввёл */
export const SPIN_ADMINS: Record<string, string> = {
  '3543': 'Сережа',
  '0631': 'Оля',
  '0621': 'Оля', // доп. вариант написания
  '1488': 'Миша',
  '1337': 'Саша',
}

/** Возвращает имя администратора по паролю прокрута или null */
export function spinAdminByPassword(password: string): string | null {
  return SPIN_ADMINS[password] ?? null
}

/** Пароль для входа в админ-панель */
export const ADMIN_PANEL_PASSWORD = '3543'

export const DEFAULT_PRIZES: Prize[] = [
  { id: 'p75', label: '75 баллов', weight: 30, color: '#22d3ee', kind: 'points', points: 75 },
  { id: 'p100', label: '100 баллов', weight: 25, color: '#a3e635', kind: 'points', points: 100 },
  { id: 'p150', label: '150 баллов', weight: 18, color: '#facc15', kind: 'points', points: 150 },
  { id: 'p200', label: '200 баллов', weight: 12, color: '#fb923c', kind: 'points', points: 200 },
  { id: 'flash', label: 'Энергетик «Флэш»', weight: 15, color: '#f472b6', kind: 'item', points: 0 },
  { id: 'm200', label: '200 ₽ на баланс', weight: 8, color: '#34d399', kind: 'money', points: 0, money: 200 },
]

const PALETTE = ['#22d3ee', '#a3e635', '#facc15', '#fb923c', '#f472b6', '#38bdf8', '#c084fc', '#4ade80']

export function nextColor(existing: Prize[]): string {
  return PALETTE[existing.length % PALETTE.length]
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
}

/** Версия набора призов по умолчанию: при повышении на устройства дозаписываются новые дефолтные призы */
const PRIZES_VERSION = 3
const PRIZES_VERSION_KEY = 'cyberx_prizes_version'

export function loadPrizes(): Prize[] {
  // важно: на первом запуске дефолты нужно ЗАПИСАТЬ, иначе syncFromCloud перезапишет
  // пустое хранилище облачным списком до того, как новые дефолтные призы попадут в локальную базу
  let hadStored = true
  let prizes: Prize[]
  try {
    const raw = localStorage.getItem(PRIZES_KEY)
    if (raw == null) {
      hadStored = false
      prizes = DEFAULT_PRIZES
    } else {
      prizes = JSON.parse(raw) as Prize[]
    }
  } catch {
    hadStored = false
    prizes = DEFAULT_PRIZES
  }
  if (!Array.isArray(prizes) || prizes.length < 2) {
    hadStored = false
    prizes = DEFAULT_PRIZES
  }
  if (!hadStored) write(PRIZES_KEY, prizes)

  // миграция: добавить появившиеся в новой версии дефолтные призы (сохраняем правки админа)
  const version = Number(localStorage.getItem(PRIZES_VERSION_KEY)) || 1
  if (version < PRIZES_VERSION) {
    const ids = new Set(prizes.map((p) => p.id))
    const missing = DEFAULT_PRIZES.filter((p) => !ids.has(p.id))
    if (missing.length > 0) {
      prizes = [...prizes, ...missing]
      write(PRIZES_KEY, prizes)
      schedulePush()
    }
    localStorage.setItem(PRIZES_VERSION_KEY, String(PRIZES_VERSION))
  }
  return prizes
}

export function savePrizes(prizes: Prize[]) {
  write(PRIZES_KEY, prizes)
  schedulePush()
}

export function loadSpins(): SpinRecord[] {
  return read<SpinRecord[]>(SPINS_KEY, [])
}

export function addSpin(record: SpinRecord) {
  const spins = loadSpins()
  spins.unshift(record)
  write(SPINS_KEY, spins)
  schedulePush()
}

export function clearSpins() {
  write(SPINS_KEY, [])
  schedulePush()
}

/** Обновляет один прокрут по id (имя/телефон/приз/баллы) */
export function updateSpin(id: string, patch: Partial<Omit<SpinRecord, 'id'>>) {
  const spins = loadSpins().map((s) => (s.id === id ? { ...s, ...patch } : s))
  write(SPINS_KEY, spins)
  schedulePush()
}

/** Удаляет один прокрут по id */
export function deleteSpin(id: string) {
  write(SPINS_KEY, loadSpins().filter((s) => s.id !== id))
  schedulePush()
}

export function buildRating(spins: SpinRecord[]): RatingRow[] {
  const map = new Map<string, RatingRow>()
  for (const s of spins) {
    const key = s.phone
    const row = map.get(key)
    if (row) {
      row.spins += 1
      row.totalPoints += s.points
      if (s.prizeKind === 'item') row.energy += 1
      row.money += s.money ?? 0
      // обновляем ФИО на самые свежие (записи отсортированы от новых к старым)
      if (!row.firstName) {
        row.firstName = s.firstName
        row.lastName = s.lastName
      }
    } else {
      map.set(key, {
        firstName: s.firstName,
        lastName: s.lastName,
        phone: s.phone,
        spins: 1,
        totalPoints: s.points,
        energy: s.prizeKind === 'item' ? 1 : 0,
        money: s.money ?? 0,
      })
    }
  }
  return Array.from(map.values()).sort((a, b) => b.spins - a.spins || b.totalPoints - a.totalPoints)
}

/** Ищет участника по номеру телефона в истории прокрутов */
export function findParticipant(phone: string): { firstName: string; lastName: string } | null {
  const digits = phone.replace(/\D/g, '').slice(-10)
  if (digits.length < 6) return null
  for (const s of loadSpins()) {
    if (s.phone.replace(/\D/g, '').slice(-10) === digits) {
      return { firstName: s.firstName, lastName: s.lastName }
    }
  }
  return null
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 6) return phone
  const first = digits.slice(-10, -8)
  const last = digits.slice(-2)
  return `+7 ${first} *** *** ** ${last}`
}

export function formatPhoneInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 11)
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 11
}

/** Нормализует телефон к виду 79XXXXXXXXX (11 цифр с кодом страны) */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  const last10 = digits.slice(-10)
  return last10.length === 10 ? '7' + last10 : digits
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}
