import type { Prize, SpinRecord, RatingRow } from '@/types'
import { schedulePush } from '@/lib/sync'

const PRIZES_KEY = 'cyberx_prizes'
const SPINS_KEY = 'cyberx_spins'

/**
 * Коды администраторов хранятся только в виде SHA-256 хешей с уникальной солью —
 * исходные пароли в коде отсутствуют и не могут быть восстановлены из репозитория.
 */

export interface AdminCode {
  name: string
  salt: string
  hash: string
}

/** Коды прокрута колеса: хеш → администратор, который его ввёл */
const SPIN_ADMIN_CODES: AdminCode[] = [
  { name: 'Сережа', salt: 'fe73580c5a4e9c04', hash: '7e9eae7b09cc11055982af55b44342a49a2f1c27f7e2c921a3687f659420754b' },
  { name: 'Оля', salt: '73e7beb550a13eb5', hash: '98780742e7366619832fa96d0808b1175eae36bd8e404ce5fe7591b5cd4864c0' },
  { name: 'Оля', salt: '77e9d645b2176681', hash: 'b70eaa55c657da13427b58088d3a94d2216f903de9e0163d59414ac68bdf95b5' },
  { name: 'Миша', salt: 'bdb7699a7bb509f4', hash: 'ec3bc29071674a612f6712d647e427263a3d1a842033e65fafb0a82eeba7764e' },
  { name: 'Саша', salt: 'a762fca98298c554', hash: 'd602e396e3dfbf50aa2bc839e283bc6b95449be8e5efb5bf6603aa35a82b77b0' },
]

/** Код входа в админ-панель (только хеш) */
const ADMIN_PANEL_CODE: AdminCode = {
  name: 'админ',
  salt: '63042ae47ad80645',
  hash: '4009e8ece9bb0e80725efcaa9dd58d7bb707796852dc58d81f296b692f747ecc',
}

/** Имена администраторов для выбора в интерфейсе */
export const ADMIN_NAMES = ['Саша', 'Оля', 'Миша', 'Сережа']

async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function matchCode(password: string, code: AdminCode): Promise<boolean> {
  return (await sha256(code.salt + password)) === code.hash
}

/** Возвращает имя администратора по коду прокрута или null */
export async function spinAdminByPassword(password: string): Promise<string | null> {
  for (const code of SPIN_ADMIN_CODES) {
    if (await matchCode(password, code)) return code.name
  }
  return null
}

/** Проверка кода входа в админ-панель */
export async function checkAdminPanelPassword(password: string): Promise<boolean> {
  return matchCode(password, ADMIN_PANEL_CODE)
}

/** Защита от перебора: после серии неудачных попыток — временная блокировка */
const FAILS_KEY = 'cyberx_code_fails'
const MAX_FAILS = 5
const LOCK_MS = 30_000

interface FailState { count: number; until: number }

function readFails(): Record<string, FailState> {
  try { return JSON.parse(localStorage.getItem(FAILS_KEY) ?? '{}') } catch { return {} }
}

function writeFails(state: Record<string, FailState>) {
  localStorage.setItem(FAILS_KEY, JSON.stringify(state))
}

/** Осталось ли блокировка; scope — 'spin' или 'admin' */
export function lockSecondsLeft(scope: string): number {
  const st = readFails()[scope]
  if (!st) return 0
  return Math.max(0, Math.ceil((st.until - Date.now()) / 1000))
}

/** Учесть неудачную попытку; возвращает секунды блокировки */
export function registerFail(scope: string): number {
  const state = readFails()
  const st = state[scope] ?? { count: 0, until: 0 }
  st.count += 1
  if (st.count >= MAX_FAILS) {
    st.until = Date.now() + LOCK_MS
    st.count = 0
  }
  state[scope] = st
  writeFails(state)
  return Math.max(0, Math.ceil((st.until - Date.now()) / 1000))
}

/** Сбросить счётчик после успешного ввода */
export function resetFails(scope: string) {
  const state = readFails()
  delete state[scope]
  writeFails(state)
}

export const DEFAULT_PRIZES: Prize[] = [
  { id: 'p75', label: '75 бонусов', weight: 30, color: '#22d3ee', kind: 'points', points: 75 },
  { id: 'p100', label: '100 бонусов', weight: 25, color: '#a3e635', kind: 'points', points: 100 },
  { id: 'p150', label: '150 бонусов', weight: 18, color: '#facc15', kind: 'points', points: 150 },
  { id: 'p200', label: '200 бонусов', weight: 12, color: '#fb923c', kind: 'points', points: 200 },
  { id: 'flash', label: 'Энергетик «Флэш»', weight: 15, color: '#f472b6', kind: 'item', points: 0 },
  { id: 'm200', label: '200 ₽ на баланс', weight: 8, color: '#34d399', kind: 'money', points: 0, money: 200 },
  { id: 'm3000', label: '3000 ₽ на баланс', weight: 1, color: '#ffd700', kind: 'money', points: 0, money: 3000, highlight: true },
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
const PRIZES_VERSION = 4

/** «75 баллов» → «75 бонусов» и т.п. */
function bonusLabel(label: string): string {
  return label
    .replace(/баллов/g, 'бонусов')
    .replace(/балла/g, 'бонуса')
    .replace(/балл(?!ы)/g, 'бонус')
}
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
  // + переименование «баллы» → «бонусы» в подписях призов
  const version = Number(localStorage.getItem(PRIZES_VERSION_KEY)) || 1
  if (version < PRIZES_VERSION) {
    const ids = new Set(prizes.map((p) => p.id))
    const missing = DEFAULT_PRIZES.filter((p) => !ids.has(p.id))
    if (missing.length > 0) {
      prizes = [...prizes, ...missing]
    }
    prizes = prizes.map((p) => ({ ...p, label: bonusLabel(p.label) }))
    write(PRIZES_KEY, prizes)
    schedulePush()
    localStorage.setItem(PRIZES_VERSION_KEY, String(PRIZES_VERSION))
  }
  return prizes
}

export function savePrizes(prizes: Prize[]) {
  write(PRIZES_KEY, prizes)
  schedulePush()
}

export function loadSpins(): SpinRecord[] {
  const spins = read<SpinRecord[]>(SPINS_KEY, [])
  // старые записи истории: «баллы» → «бонусы»
  const relabeled = spins.map((s) => ({ ...s, prizeLabel: bonusLabel(s.prizeLabel) }))
  if (relabeled.some((s, i) => s.prizeLabel !== spins[i].prizeLabel)) {
    write(SPINS_KEY, relabeled)
  }
  return relabeled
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
