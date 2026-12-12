import { useEffect, useState } from 'react'
import type { Prize, SpinRecord } from '@/types'
import {
  ADMIN_NAMES,
  checkAdminPanelPassword,
  lockSecondsLeft,
  registerFail,
  resetFails,
  buildRating,
  clearSpins,
  deleteSpin,
  loadPrizes,
  loadSpins,
  maskPhone,
  nextColor,
  uid,
  updateSpin,
} from '@/lib/storage'
import { DB_UPDATED_EVENT, DB_STATUS_EVENT, getCloudStatus, getCloudToken, setCloudToken, type CloudStatus } from '@/lib/sync'

interface AdminPanelProps {
  prizes: Prize[]
  onSavePrizes: (prizes: Prize[]) => void
  onClose: () => void
}

type Tab = 'prizes' | 'participants' | 'history' | 'cloud'

interface EditDraft {
  firstName: string
  lastName: string
  phone: string
  prizeLabel: string
  points: string
  admin: string
}

export function AdminPanel({ prizes, onSavePrizes, onClose }: AdminPanelProps) {
  const [password, setPassword] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [authError, setAuthError] = useState(false)
  const [tab, setTab] = useState<Tab>('prizes')
  const [draft, setDraft] = useState<Prize[]>(prizes)
  const [spins, setSpins] = useState<SpinRecord[]>(loadSpins())
  const [confirmReset, setConfirmReset] = useState(false)
  const [newLabel, setNewLabel] = useState('')
  const [newPoints, setNewPoints] = useState('')
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<EditDraft>({ firstName: '', lastName: '', phone: '', prizeLabel: '', points: '', admin: '' })
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>(getCloudStatus())
  const [cloudTokenDraft, setCloudTokenDraft] = useState(getCloudToken() ?? '')
  const [cloudSaved, setCloudSaved] = useState(false)

  useEffect(() => {
    const onStatus = () => {
      setCloudStatus(getCloudStatus())
      setCloudTokenDraft(getCloudToken() ?? '')
    }
    window.addEventListener(DB_STATUS_EVENT, onStatus)
    return () => window.removeEventListener(DB_STATUS_EVENT, onStatus)
  }, [])

  const refreshSpins = () => setSpins(loadSpins())
  useEffect(() => {
    const reload = () => {
      setSpins(loadSpins())
      setDraft(loadPrizes())
    }
    window.addEventListener(DB_UPDATED_EVENT, reload)
    return () => window.removeEventListener(DB_UPDATED_EVENT, reload)
  }, [])

  /** полная дата и время прокрута: 07.12.2026, 16:38:05 */
  const fmtTs = (ts: number) =>
    new Date(ts).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })

  const tryUnlock = async (e: React.FormEvent) => {
    e.preventDefault()
    const locked = lockSecondsLeft('admin')
    if (locked > 0) {
      setAuthError(true)
      return
    }
    if (await checkAdminPanelPassword(password)) {
      resetFails('admin')
      setUnlocked(true)
      setAuthError(false)
    } else {
      registerFail('admin')
      setAuthError(true)
    }
  }

  const updateDraft = (id: string, patch: Partial<Prize>) => {
    setDraft((d) => d.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }

  const save = () => {
    const valid = draft.filter((p) => p.label.trim() && p.weight > 0)
    if (valid.length < 2) return
    onSavePrizes(valid)
  }

  const addPrize = () => {
    if (!newLabel.trim()) return
    const points = parseInt(newPoints, 10)
    setDraft((d) => [
      ...d,
      {
        id: uid(),
        label: newLabel.trim(),
        weight: 10,
        color: nextColor(d),
        kind: points > 0 ? 'points' : 'item',
        points: points > 0 ? points : 0,
      },
    ])
    setNewLabel('')
    setNewPoints('')
  }

  const totalWeight = draft.reduce((s, p) => s + Math.max(0, p.weight), 0) || 1

  const resetAll = () => {
    clearSpins()
    refreshSpins()
    setSelectedPhone(null)
    setConfirmReset(false)
  }

  const startEdit = (s: SpinRecord) => {
    setEditingId(s.id)
    setDeletingId(null)
    setEditDraft({
      firstName: s.firstName,
      lastName: s.lastName,
      phone: s.phone,
      prizeLabel: s.prizeLabel,
      points: String(s.points),
      admin: s.admin ?? '',
    })
  }

  const saveEdit = () => {
    if (!editingId) return
    if (!editDraft.firstName.trim() || !editDraft.lastName.trim() || !editDraft.phone.trim() || !editDraft.prizeLabel.trim()) return
    updateSpin(editingId, {
      firstName: editDraft.firstName.trim(),
      lastName: editDraft.lastName.trim(),
      phone: editDraft.phone.replace(/\D/g, ''),
      prizeLabel: editDraft.prizeLabel.trim(),
      prizeKind: parseInt(editDraft.points, 10) > 0 ? 'points' : 'item',
      points: parseInt(editDraft.points, 10) || 0,
      admin: editDraft.admin || undefined,
    })
    setEditingId(null)
    refreshSpins()
  }

  const confirmDelete = () => {
    if (!deletingId) return
    deleteSpin(deletingId)
    setDeletingId(null)
    refreshSpins()
  }

  const inputCls =
    'w-full rounded-md border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-400'

  const tabBtn = (t: Tab) =>
    `rounded-md px-4 py-2 text-sm transition focus:outline-none focus:ring-2 focus:ring-cyan-300 ${tab === t ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:bg-slate-800'}`

  const participants = buildRating(spins)
  const selected = selectedPhone ? participants.find((p) => p.phone === selectedPhone) : null
  const participantSpins = selectedPhone ? spins.filter((s) => s.phone === selectedPhone) : []

  const renderSpinRow = (s: SpinRecord) => {
    if (editingId === s.id) {
      return (
        <tr key={s.id} className="bg-slate-800/50">
          <td className="px-3 py-2 whitespace-nowrap text-slate-400">
            {fmtTs(s.ts)}
          </td>
          <td className="px-3 py-2">
            <div className="flex gap-1">
              <input value={editDraft.firstName} onChange={(e) => setEditDraft((d) => ({ ...d, firstName: e.target.value }))} className={inputCls} placeholder="Имя" aria-label="Имя" />
              <input value={editDraft.lastName} onChange={(e) => setEditDraft((d) => ({ ...d, lastName: e.target.value }))} className={inputCls} placeholder="Фамилия" aria-label="Фамилия" />
            </div>
          </td>
          <td className="px-3 py-2">
            <input value={editDraft.phone} onChange={(e) => setEditDraft((d) => ({ ...d, phone: e.target.value }))} className={inputCls} placeholder="Телефон" aria-label="Телефон" />
          </td>
          <td className="px-3 py-2">
            <div className="flex gap-1">
              <input value={editDraft.prizeLabel} onChange={(e) => setEditDraft((d) => ({ ...d, prizeLabel: e.target.value }))} className={inputCls} placeholder="Приз" aria-label="Приз" />
              <input type="number" value={editDraft.points} onChange={(e) => setEditDraft((d) => ({ ...d, points: e.target.value }))} className={`${inputCls} w-20`} placeholder="Бонусы" aria-label="Бонусы" />
            </div>
          </td>
          <td className="px-3 py-2">
            <select
              value={editDraft.admin}
              onChange={(e) => setEditDraft((d) => ({ ...d, admin: e.target.value }))}
              className={inputCls}
              aria-label="Админ"
            >
              <option value="">—</option>
              {ADMIN_NAMES.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </td>
          <td className="px-3 py-2">
            <div className="flex gap-1 whitespace-nowrap">
              <button onClick={saveEdit} className="rounded-md bg-cyan-500 px-2 py-1 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300">Сохранить</button>
              <button onClick={() => setEditingId(null)} className="rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500">Отмена</button>
            </div>
          </td>
        </tr>
      )
    }
    return (
      <tr key={s.id}>
        <td className="px-3 py-2 whitespace-nowrap text-slate-400">
          {fmtTs(s.ts)}
        </td>
        <td className="px-3 py-2">{s.firstName} {s.lastName}</td>
        <td className="px-3 py-2 text-slate-400">{maskPhone(s.phone)}</td>
        <td className="px-3 py-2 text-cyan-300">{s.prizeLabel}{s.points > 0 ? ` (${s.points})` : s.money ? ` (${s.money} ₽)` : ''}</td>
        <td className="px-3 py-2 text-slate-400">{s.admin ?? '—'}</td>
        <td className="px-3 py-2">
          {deletingId === s.id ? (
            <div className="flex gap-1 whitespace-nowrap">
              <button onClick={confirmDelete} className="rounded-md bg-red-500 px-2 py-1 text-xs font-semibold text-white transition hover:bg-red-400 focus:outline-none focus:ring-2 focus:ring-red-300">Удалить?</button>
              <button onClick={() => setDeletingId(null)} className="rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500">Нет</button>
            </div>
          ) : (
            <div className="flex gap-1 whitespace-nowrap">
              <button onClick={() => startEdit(s)} className="rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500" aria-label="Редактировать прокрут">Изменить</button>
              <button onClick={() => { setDeletingId(s.id); setEditingId(null) }} className="rounded-md px-2 py-1 text-xs text-red-400 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500" aria-label="Удалить прокрут">✕</button>
            </div>
          )}
        </td>
      </tr>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Панель администратора"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-700 px-6 py-4">
          <h2 className="text-lg font-bold text-slate-100">Админ-панель</h2>
          <button
            onClick={onClose}
            className="rounded-md px-3 py-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-500"
            aria-label="Закрыть"
          >
            ✕
          </button>
        </div>

        {!unlocked ? (
          <form onSubmit={tryUnlock} className="p-6">
            <label className="block text-sm text-slate-300">
              Пароль администратора
              <input
                type="password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-slate-100 outline-none focus:border-cyan-400"
                placeholder="••••"
              />
            </label>
            {authError && <p className="mt-2 text-sm text-red-400">Неверный пароль</p>}
            <button
              type="submit"
              className="mt-4 w-full rounded-md bg-cyan-500 px-4 py-2 font-semibold text-slate-950 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300"
            >
              Войти
            </button>
          </form>
        ) : (
          <>
            <div className="flex gap-2 border-b border-slate-700 px-6 py-3">
              <button onClick={() => setTab('prizes')} className={tabBtn('prizes')}>Призы и шансы</button>
              <button onClick={() => setTab('participants')} className={tabBtn('participants')}>Участники</button>
              <button onClick={() => setTab('history')} className={tabBtn('history')}>История и сброс</button>
              <button onClick={() => setTab('cloud')} className={tabBtn('cloud')}>Синхронизация</button>
            </div>

            <div className="overflow-y-auto p-6">
              {tab === 'prizes' && (
                <div className="space-y-4">
                  {draft.map((p) => {
                    const chance = ((Math.max(0, p.weight) / totalWeight) * 100).toFixed(1)
                    return (
                      <div key={p.id} className="flex items-center gap-3 rounded-lg border border-slate-700 bg-slate-800 p-3">
                        <span className="h-6 w-6 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden />
                        <input
                          value={p.label}
                          onChange={(e) => updateDraft(p.id, { label: e.target.value })}
                          className="min-w-0 flex-1 rounded-md border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-400"
                          aria-label="Название приза"
                        />
                        <label className="flex shrink-0 items-center gap-1 text-xs text-slate-400">
                          Шанс
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            value={p.weight}
                            onChange={(e) => updateDraft(p.id, { weight: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                            className="w-16 rounded-md border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-400"
                            aria-label="Вес приза"
                          />
                        </label>
                        <span className="w-14 shrink-0 text-right text-xs text-cyan-300">{chance}%</span>
                        <button
                          onClick={() => setDraft((d) => d.filter((x) => x.id !== p.id))}
                          disabled={draft.length <= 2}
                          className="shrink-0 rounded-md px-2 py-1 text-red-400 transition hover:bg-slate-700 disabled:opacity-30 focus:outline-none focus:ring-2 focus:ring-red-500"
                          aria-label="Удалить приз"
                          title={draft.length <= 2 ? 'Минимум два приза' : 'Удалить приз'}
                        >
                          ✕
                        </button>
                      </div>
                    )
                  })}

                  <div className="flex items-center gap-3 rounded-lg border border-dashed border-slate-600 p-3">
                    <input
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      placeholder="Новый приз"
                      className="min-w-0 flex-1 rounded-md border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-400"
                    />
                    <input
                      type="number"
                      value={newPoints}
                      onChange={(e) => setNewPoints(e.target.value)}
                      placeholder="Бонусы"
                      className="w-20 rounded-md border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 outline-none focus:border-cyan-400"
                      aria-label="Бонусы приза"
                    />
                    <button
                      onClick={addPrize}
                      className="shrink-0 rounded-md border border-slate-600 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500"
                    >
                      Добавить
                    </button>
                  </div>

                  <button
                    onClick={save}
                    className="w-full rounded-md bg-cyan-500 px-4 py-2 font-semibold text-slate-950 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300"
                  >
                    Сохранить призы
                  </button>
                </div>
              )}

              {tab === 'participants' && (
                <div className="space-y-4">
                  {selectedPhone === null ? (
                    <>
                      {participants.length === 0 ? (
                        <p className="py-8 text-center text-sm text-slate-500">Участников пока нет — после прокрутов они появятся здесь</p>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-slate-700">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-slate-800 text-slate-300">
                              <tr>
                                <th className="px-3 py-2">#</th>
                                <th className="px-3 py-2">Участник</th>
                                <th className="px-3 py-2">Телефон</th>
                                <th className="px-3 py-2 text-right">Прокруты</th>
                                <th className="px-3 py-2 text-right">Бонусы</th>
                                <th className="px-3 py-2"></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800 text-slate-300">
                              {participants.map((row, i) => (
                                <tr key={row.phone}>
                                  <td className="px-3 py-2 text-slate-400">{i + 1}</td>
                                  <td className="px-3 py-2">{row.firstName} {row.lastName}</td>
                                  <td className="px-3 py-2 text-slate-400">{maskPhone(row.phone)}</td>
                                  <td className="px-3 py-2 text-right">{row.spins}</td>
                                  <td className="px-3 py-2 text-right text-cyan-300">{row.totalPoints}</td>
                                  <td className="px-3 py-2 text-right">
                                    <button
                                      onClick={() => setSelectedPhone(row.phone)}
                                      className="rounded-md border border-slate-600 px-2 py-1 text-xs text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500"
                                    >
                                      Начисления
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between">
                        <button
                          onClick={() => { setSelectedPhone(null); setEditingId(null); setDeletingId(null) }}
                          className="rounded-md border border-slate-600 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500"
                        >
                          ← Все участники
                        </button>
                      </div>
                      {selected && (
                        <div className="rounded-lg border border-slate-700 bg-slate-800 p-4">
                          <p className="text-base font-bold text-slate-100">{selected.firstName} {selected.lastName}</p>
                          <p className="text-sm text-slate-400">{maskPhone(selected.phone)}</p>
                          <p className="mt-2 text-sm text-slate-300">
                            Прокрутов: <b>{selected.spins}</b> · Всего начислено: <b className="text-cyan-300">{selected.totalPoints} бонусов</b>
                          </p>
                        </div>
                      )}
                      {participantSpins.length === 0 ? (
                        <p className="py-8 text-center text-sm text-slate-500">У участника нет прокрутов</p>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-slate-700">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-slate-800 text-slate-300">
                              <tr>
                                <th className="px-3 py-2">Время</th>
                                <th className="px-3 py-2">Участник</th>
                                <th className="px-3 py-2">Телефон</th>
                                <th className="px-3 py-2">Начисление</th>
                                <th className="px-3 py-2">Админ</th>
                                <th className="px-3 py-2"></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800 text-slate-300">
                              {participantSpins.map(renderSpinRow)}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {tab === 'history' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-slate-400">Всего прокрутов: {spins.length}</p>
                    {!confirmReset ? (
                      <button
                        onClick={() => setConfirmReset(true)}
                        disabled={spins.length === 0}
                        className="rounded-md border border-red-500/50 px-3 py-1.5 text-sm text-red-400 transition hover:bg-red-500/10 disabled:opacity-30 focus:outline-none focus:ring-2 focus:ring-red-500"
                      >
                        Сбросить историю и рейтинг
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          onClick={resetAll}
                          className="rounded-md bg-red-500 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-red-400 focus:outline-none focus:ring-2 focus:ring-red-300"
                        >
                          Подтвердить сброс
                        </button>
                        <button
                          onClick={() => setConfirmReset(false)}
                          className="rounded-md border border-slate-600 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500"
                        >
                          Отмена
                        </button>
                      </div>
                    )}
                  </div>

                  {spins.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">Прокрутов пока не было</p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-700">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-800 text-slate-300">
                          <tr>
                            <th className="px-3 py-2">Время</th>
                            <th className="px-3 py-2">Участник</th>
                            <th className="px-3 py-2">Телефон</th>
                            <th className="px-3 py-2">Начисление</th>
                            <th className="px-3 py-2">Админ</th>
                            <th className="px-3 py-2"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 text-slate-300">
                          {spins.slice(0, 50).map(renderSpinRow)}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {tab === 'cloud' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-slate-700 bg-slate-800 p-4">
                    <p className="text-sm font-semibold text-slate-200">Общая база данных</p>
                    <p className="mt-1 text-sm text-slate-400">
                      Статус:{' '}
                      {cloudStatus === 'connected' ? (
                        <span className="font-semibold text-lime-400">подключено — прокруты видны на всех устройствах</span>
                      ) : (
                        <span className="font-semibold text-amber-400">только чтение — устройство видит общий рейтинг, но не записывает</span>
                      )}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-500">
                      Введите ключ синхронизации (GitHub token), чтобы это устройство могло записывать прокруты и изменения
                      призов в общую базу. Ключ хранится только на этом устройстве и никуда не отправляется, кроме GitHub.
                      Вводится один раз на каждом рабочем устройстве администратора.
                    </p>
                  </div>

                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault()
                      setCloudToken(cloudTokenDraft)
                      setCloudSaved(true)
                      setTimeout(() => setCloudSaved(false), 2500)
                    }}
                  >
                    <input
                      type="password"
                      value={cloudTokenDraft}
                      onChange={(e) => setCloudTokenDraft(e.target.value)}
                      placeholder="github_pat_…"
                      autoComplete="off"
                      className="w-full rounded-md border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-cyan-400"
                      aria-label="Ключ синхронизации"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={!cloudTokenDraft.trim()}
                        className="rounded-md bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-cyan-300"
                      >
                        Сохранить ключ
                      </button>
                      {cloudStatus === 'connected' && (
                        <button
                          type="button"
                          onClick={() => {
                            setCloudToken(null)
                            setCloudTokenDraft('')
                          }}
                          className="rounded-md border border-slate-600 px-4 py-2 text-sm text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500"
                        >
                          Отключить
                        </button>
                      )}
                    </div>
                    {cloudSaved && <p className="text-sm text-lime-400">Ключ сохранён. Данные синхронизируются автоматически.</p>}
                  </form>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
