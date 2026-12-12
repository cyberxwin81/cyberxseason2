import { useEffect, useMemo, useState } from 'react'
import { buildRating, loadSpins, maskPhone } from '@/lib/storage'
import { DB_UPDATED_EVENT, syncFromCloud } from '@/lib/sync'
import { Header } from '@/components/Header'
import { Snowfall } from '@/components/Snowfall'
import { Countdown } from '@/components/Countdown'

/** Звания CS2 по убыванию: место 1 → Global Elite … место 18 → Silver I.
 *  Показываются только те звания, под которые хватает участников. */
const RANKS = [
  { name: 'The Global Elite', icon: 'assets/ranks/rank-18.png' },
  { name: 'Supreme Master First Class', icon: 'assets/ranks/rank-17.png' },
  { name: 'Legendary Eagle Master', icon: 'assets/ranks/rank-16.png' },
  { name: 'Legendary Eagle', icon: 'assets/ranks/rank-15.png' },
  { name: 'Distinguished Master Guardian', icon: 'assets/ranks/rank-14.png' },
  { name: 'Master Guardian Elite', icon: 'assets/ranks/rank-13.png' },
  { name: 'Master Guardian II', icon: 'assets/ranks/rank-12.png' },
  { name: 'Master Guardian I', icon: 'assets/ranks/rank-11.png' },
  { name: 'Gold Nova Master', icon: 'assets/ranks/rank-10.png' },
  { name: 'Gold Nova III', icon: 'assets/ranks/rank-09.png' },
  { name: 'Gold Nova II', icon: 'assets/ranks/rank-08.png' },
  { name: 'Gold Nova I', icon: 'assets/ranks/rank-07.png' },
  { name: 'Silver Elite Master', icon: 'assets/ranks/rank-06.png' },
  { name: 'Silver Elite', icon: 'assets/ranks/rank-05.png' },
  { name: 'Silver IV', icon: 'assets/ranks/rank-04.png' },
  { name: 'Silver III', icon: 'assets/ranks/rank-03.png' },
  { name: 'Silver II', icon: 'assets/ranks/rank-02.png' },
  { name: 'Silver I', icon: 'assets/ranks/rank-01.png' },
] as const

const PODIUM = ['cx-podium-1', 'cx-podium-2', 'cx-podium-3'] as const
const MEDAL = ['cx-medal-1', 'cx-medal-2', 'cx-medal-3'] as const
const MEDAL_ICON = ['🥇', '🥈', '🥉'] as const

export default function Rating() {
  const [spins, setSpins] = useState(loadSpins)
  useEffect(() => {
    const reload = () => setSpins(loadSpins())
    window.addEventListener(DB_UPDATED_EVENT, reload)
    return () => window.removeEventListener(DB_UPDATED_EVENT, reload)
  }, [])

  // автообновление: подтягиваем свежие прокруты с других устройств каждые 20 секунд
  useEffect(() => {
    const timer = setInterval(() => {
      syncFromCloud().catch(() => {})
    }, 20000)
    return () => clearInterval(timer)
  }, [])
  const rating = useMemo(() => buildRating(spins), [spins])

  // общие счётчики выигрышей: баллы, энергетики, деньги на баланс
  const totals = useMemo(
    () => ({
      points: spins.reduce((a, s) => a + (s.prizeKind === 'points' ? s.points : 0), 0),
      energy: spins.filter((s) => s.prizeKind === 'item').length,
      money: spins.reduce((a, s) => a + (s.money ?? 0), 0),
    }),
    [spins],
  )

  return (
    <div className="cx-page relative flex min-h-dvh flex-col text-slate-100">
      <Snowfall />

      <Header />

      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <div className="mb-6 flex justify-center">
          <Countdown />
        </div>

        {rating.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 py-16 text-center">
            <p className="text-lg text-slate-400">Пока никто не крутил колесо</p>
            <p className="mt-2 text-sm text-slate-500">Рейтинг появится после первых прокрутов</p>
          </div>
        ) : (
          <>
            {/* Общие счётчики выигрышей */}
            <div className="mb-6 grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Бонусы выиграно
                </p>
                <p className="mt-1 text-xl font-bold text-cyan-300">{totals.points}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Энергетиков выиграно
                </p>
                <p className="mt-1 text-xl font-bold text-pink-300">{totals.energy}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Денег на баланс
                </p>
                <p className="mt-1 text-xl font-bold text-emerald-300">{totals.money} ₽</p>
              </div>
            </div>

            {/* Мобильная версия — карточки */}
            <div className="space-y-3 sm:hidden">
              {rating.map((row, i) => {
                const podium = i < 3
                const rank = i < RANKS.length ? RANKS[i] : null
                return (
                  <div
                    key={row.phone}
                    className={`rounded-xl p-3 ${podium ? PODIUM[i] : 'border border-slate-800 bg-slate-900/80'}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={`w-8 shrink-0 text-center font-bold ${podium ? MEDAL[i] : 'text-slate-300'}`}>
                        {podium && <span aria-hidden>{MEDAL_ICON[i]} </span>}
                        {i + 1}
                      </span>
                      {rank && (
                        <img
                          src={rank.icon}
                          alt={rank.name}
                          title={rank.name}
                          className="h-8 w-auto shrink-0 object-contain"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className={`truncate font-semibold ${podium ? MEDAL[i] : 'text-slate-200'}`}>
                          {row.firstName} {row.lastName}
                        </p>
                        <p className="truncate text-xs text-slate-400">{maskPhone(row.phone)}</p>
                      </div>
                    </div>
                    <div className="mt-2 flex justify-between border-t border-slate-800 pt-2 text-sm">
                      <span className="text-slate-400">Прокруты: <b className="text-slate-200">{row.spins}</b></span>
                      <span className="text-slate-400">Бонусы: <b className="text-cyan-300">{row.totalPoints}</b></span>
                    </div>
                    <div className="mt-1.5 flex justify-between text-sm">
                      <span className="text-slate-400">Энергетики: <b className="text-pink-300">{row.energy}</b></span>
                      <span className="text-slate-400">На баланс: <b className="text-emerald-300">{row.money} ₽</b></span>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Десктопная версия — таблица */}
            <div className="hidden overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/80 sm:block">
            <table className="w-full min-w-[860px] text-center">
              <thead className="bg-slate-800 text-sm text-slate-300">
                <tr>
                  <th className="whitespace-nowrap px-3 py-3">#</th>
                  <th className="whitespace-nowrap px-3 py-3">Участник</th>
                  <th className="whitespace-nowrap px-3 py-3">Звание</th>
                  <th className="whitespace-nowrap px-3 py-3">Телефон</th>
                  <th className="whitespace-nowrap px-3 py-3">Прокруты</th>
                  <th className="whitespace-nowrap px-3 py-3">Бонусы</th>
                  <th className="whitespace-nowrap px-3 py-3">Энергетики</th>
                  <th className="whitespace-nowrap px-3 py-3">На баланс</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {rating.map((row, i) => {
                  const podium = i < 3
                  const rank = i < RANKS.length ? RANKS[i] : null
                  return (
                    <tr key={row.phone} className={podium ? PODIUM[i] : 'text-slate-300'}>
                      <td className={`px-3 py-3 font-bold ${podium ? MEDAL[i] : 'text-slate-300'}`}>
                        <span className="flex items-center justify-center gap-1.5 leading-none">
                          {podium && <span aria-hidden>{MEDAL_ICON[i]}</span>}
                          <span>{i + 1}</span>
                        </span>
                      </td>
                      <td className={`whitespace-nowrap px-3 py-3 font-semibold ${podium ? MEDAL[i] : 'text-slate-300'}`}>
                        {row.firstName} {row.lastName}
                      </td>
                      <td className="px-3 py-3">
                        {rank ? (
                          <span className="flex h-9 items-center justify-center">
                            <img
                              src={rank.icon}
                              alt={rank.name}
                              title={rank.name}
                              className="h-9 w-auto object-contain"
                            />
                          </span>
                        ) : (
                          <span className="text-xs text-slate-600">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-400">{maskPhone(row.phone)}</td>
                      <td className="px-3 py-3 font-bold">{row.spins}</td>
                      <td className="px-3 py-3">{row.totalPoints}</td>
                      <td className="px-3 py-3 text-pink-300">{row.energy}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-emerald-300">{row.money} ₽</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
