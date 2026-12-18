import type { Prize, SpinRecord } from '@/types'

/**
 * Общая база данных через GitHub.
 * Файл data/db.json в репозитории — единое хранилище для всех устройств.
 *
 * Чтение: публичный URL GitHub Pages (токен не нужен — рейтинг виден всем).
 * Запись: Contents API с токеном, который администратор вводит один раз
 * в админ-панели на каждом рабочем устройстве (хранится в localStorage).
 * Токен НЕ зашит в код и НЕ попадает в репозиторий.
 */

const REPO = 'sorokin1969s-hash/cyberx-wheel'
const DB_PATH = 'data/db.json'
// публичное чтение — через raw.githubusercontent (отдаёт свежий файл сразу после пуша)
const PAGES_URL = `https://raw.githubusercontent.com/${REPO}/main/${DB_PATH}`
const API_URL = `https://api.github.com/repos/${REPO}/contents/${DB_PATH}`

const SPINS_KEY = 'cyberx_spins'
const PRIZES_KEY = 'cyberx_prizes'
const TOKEN_KEY = 'cyberx_db_token'

export interface DbData {
  spins: SpinRecord[]
  prizes: Prize[]
}

/** Событие: локальная база обновилась из облака — страницы должны перечитать данные */
export const DB_UPDATED_EVENT = 'cyberx:db-updated'
/** Событие: изменился статус подключения облака */
export const DB_STATUS_EVENT = 'cyberx:db-status'

export type CloudStatus = 'off' | 'read-only' | 'connected'

function lsRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw == null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

function readLocal(): DbData {
  return { spins: lsRead<SpinRecord[]>(SPINS_KEY, []), prizes: lsRead<Prize[]>(PRIZES_KEY, []) }
}

function writeLocal(data: DbData) {
  localStorage.setItem(SPINS_KEY, JSON.stringify(data.spins))
  localStorage.setItem(PRIZES_KEY, JSON.stringify(data.prizes))
}

/** Токен синхронизации, введённый в админ-панели (null — устройство читает только публичный рейтинг) */
export function getCloudToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setCloudToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token.trim())
  else localStorage.removeItem(TOKEN_KEY)
  window.dispatchEvent(new Event(DB_STATUS_EVENT))
  if (token) schedulePush()
}

export function getCloudStatus(): CloudStatus {
  return getCloudToken() ? 'connected' : 'read-only'
}

/** Union по id: локальные записи приоритетнее, чужие дописываются */
function mergeDb(remote: DbData | null, local: DbData): DbData {
  if (!remote) return local
  const spins = new Map<string, SpinRecord>()
  for (const s of remote.spins) spins.set(s.id, s)
  const localIds = new Set<string>()
  for (const s of local.spins) {
    spins.set(s.id, s)
    localIds.add(s.id)
  }
  const prizes = new Map<string, Prize>()
  for (const p of remote.prizes) prizes.set(p.id, p)
  for (const p of local.prizes) prizes.set(p.id, p)
  // порядок: локальные сначала (новые сверху), затем появившиеся на других устройствах
  const mergedSpins = local.spins.concat(remote.spins.filter((s) => !localIds.has(s.id)))
  return { spins: mergedSpins, prizes: Array.from(prizes.values()) }
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

function authHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

async function fetchPublic(): Promise<DbData | null> {
  // cache-bust обходит кэш браузера; GitHub Pages отдаёт свежий файл в течение ~минуты после пуша
  const res = await fetch(`${PAGES_URL}?t=${Date.now()}`, { cache: 'no-store' })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`read ${res.status}`)
  const data = (await res.json()) as DbData
  if (!Array.isArray(data.spins) || !Array.isArray(data.prizes)) throw new Error('bad db shape')
  return data
}

async function fetchRemoteApi(token: string): Promise<{ data: DbData; sha: string | null } | null> {
  const res = await fetch(`${API_URL}?ref=main`, { headers: authHeaders(token) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`read ${res.status}`)
  const meta = await res.json()
  const content = atob(String(meta.content || '').replace(/\n/g, ''))
  const bytes = Uint8Array.from(content, (c) => c.charCodeAt(0))
  const data = JSON.parse(new TextDecoder().decode(bytes)) as DbData
  if (!Array.isArray(data.spins) || !Array.isArray(data.prizes)) throw new Error('bad db shape')
  return { data, sha: meta.sha ?? null }
}

async function putRemote(data: DbData, sha: string | null, token: string): Promise<void> {
  const body: Record<string, unknown> = {
    message: 'db sync',
    content: toBase64(JSON.stringify(data)),
    branch: 'main',
  }
  if (sha) body.sha = sha
  const res = await fetch(API_URL, {
    method: 'PUT',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (res.status === 409 || res.status === 422) throw new Error('conflict')
  if (res.status === 401 || res.status === 403) throw new Error('bad-token')
  if (!res.ok) throw new Error(`write ${res.status}`)
}

// ---------- push с очередью и ретрами ----------

let pushTimer: ReturnType<typeof setTimeout> | null = null
let pushing = false
let pushAgain = false

export function schedulePush() {
  if (!getCloudToken()) return // без токена устройство работает локально / только читает
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = setTimeout(runPush, 1500)
}

async function runPush() {
  const token = getCloudToken()
  if (!token) return
  if (pushing) {
    pushAgain = true
    return
  }
  pushing = true
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const remote = await fetchRemoteApi(token)
        const local = readLocal()
        const merged = mergeDb(remote?.data ?? null, local)
        await putRemote(merged, remote?.sha ?? null, token)
        return
      } catch (e) {
        const msg = String(e)
        if (msg.includes('conflict')) continue // refetch и повтор
        if (msg.includes('bad-token')) {
          // токен отозван/неверен — отключаем запись, чтение продолжает работать
          setCloudToken(null)
          window.dispatchEvent(new Event(DB_STATUS_EVENT))
          return
        }
        if (attempt === 3) console.warn('sync push failed', e)
      }
    }
  } finally {
    pushing = false
    if (pushAgain) {
      pushAgain = false
      schedulePush()
    }
  }
}

/** Первая загрузка: подтягиваем общую базу и объединяем с локальной */
export async function initSync() {
  try {
    await syncFromCloud()
  } catch {
    // офлайн — работаем на локальной базе, синхронизация подхватится позже
  }
}

/**
 * Подтягивает свежую публичную базу.
 * Локальный кэш ПЕРЕЗАПИСЫВАЕТСЯ содержимым опубликованной базы — устройства
 * всегда показывают ровно её, старые локальные данные не «воскресают».
 * Единственное исключение — свежие прокруты (созданные <60 сек назад, которых
 * ещё нет в базе): они защищены и выгружаются первым же пушем.
 * Возвращает true, если данные изменились.
 */
export async function syncFromCloud(): Promise<boolean> {
  const remote = await fetchPublic()
  if (!remote) return false
  const local = readLocal()
  const cutoff = Date.now() - 60000
  const remoteIds = new Set(remote.spins.map((s) => s.id))
  const fresh = local.spins.filter((s) => s.ts > cutoff && !remoteIds.has(s.id))
  const merged: DbData = { spins: remote.spins.concat(fresh), prizes: remote.prizes }
  const changed =
    JSON.stringify(merged.spins) !== JSON.stringify(local.spins) ||
    JSON.stringify(merged.prizes) !== JSON.stringify(local.prizes)
  if (!changed) return false
  writeLocal(merged)
  if (fresh.length > 0) schedulePush()
  window.dispatchEvent(new Event(DB_UPDATED_EVENT))
  return true
}
