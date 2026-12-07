import { useEffect, useState } from 'react'

const DEADLINE = new Date('2027-02-28T23:59:59')

function parts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
  }
}

function Cell({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex min-w-[3.2rem] flex-col items-center rounded-lg border border-slate-700/70 bg-slate-900/70 px-2 py-1.5">
      <span className="font-display text-lg font-bold tabular-nums text-cyan-200">{String(value).padStart(2, '0')}</span>
      <span className="text-[10px] uppercase tracking-wider text-slate-500">{label}</span>
    </div>
  )
}

/** Обратный отсчёт до окончания активности (28 февраля 2027) */
export function Countdown() {
  const [left, setLeft] = useState(() => parts(DEADLINE.getTime() - Date.now()))

  useEffect(() => {
    const t = setInterval(() => setLeft(parts(DEADLINE.getTime() - Date.now())), 1000)
    return () => clearInterval(t)
  }, [])

  const done = DEADLINE.getTime() - Date.now() <= 0

  return (
    <div className="flex flex-col items-center gap-1.5" role="timer" aria-label="Таймер до окончания активности">
      <p className="text-xs uppercase tracking-[0.25em] text-slate-400">До конца активности</p>
      {done ? (
        <p className="font-display text-lg font-bold text-rose-300">Активность завершена</p>
      ) : (
        <div className="flex gap-2">
          <Cell value={left.d} label="дни" />
          <Cell value={left.h} label="часы" />
          <Cell value={left.m} label="мин" />
          <Cell value={left.s} label="сек" />
        </div>
      )}
      <p className="text-[11px] text-slate-500">Финал — 28 февраля 2027</p>
    </div>
  )
}
