import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Prize } from '@/types'
import { addSpin, loadPrizes, savePrizes, uid } from '@/lib/storage'
import { DB_UPDATED_EVENT, syncFromCloud } from '@/lib/sync'
import { playFanfare, setSoundEnabled, isSoundEnabled } from '@/lib/sound'
import { Wheel } from '@/components/Wheel'
import { Confetti } from '@/components/Confetti'
import { SpinDialog } from '@/components/SpinDialog'
import { AdminPanel } from '@/components/AdminPanel'
import { Header } from '@/components/Header'
import { Snowfall } from '@/components/Snowfall'
import { Countdown } from '@/components/Countdown'
import { IdleVideo } from '@/components/IdleVideo'

export default function Home() {
  const [prizes, setPrizes] = useState<Prize[]>(loadPrizes)
  useEffect(() => {
    const reload = () => setPrizes(loadPrizes())
    window.addEventListener(DB_UPDATED_EVENT, reload)
    return () => window.removeEventListener(DB_UPDATED_EVENT, reload)
  }, [])

  // автообновление призов, если их поменяли на другом устройстве
  useEffect(() => {
    const timer = setInterval(() => {
      syncFromCloud().catch(() => {})
    }, 30000)
    return () => clearInterval(timer)
  }, [])
  const [spinning, setSpinning] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [result, setResult] = useState<Prize | null>(null)
  const [confettiFire, setConfettiFire] = useState(false)
  const [soundOn, setSoundOn] = useState(isSoundEnabled())
  const spinFnRef = useRef<(() => void) | null>(null)

  const registerSpin = useCallback((fn: () => void) => {
    spinFnRef.current = fn
  }, [])

  const handleSpinEnd = useCallback((prize: Prize) => {
    setResult(prize)
    setConfettiFire(true)
    playFanfare()
    setTimeout(() => setConfettiFire(false), 6500)
  }, [])

  const handleConfirm = (firstName: string, lastName: string, phone: string, adminName: string) => {
    setDialogOpen(false)
    // запись добавится после остановки колеса — сохраняем участника во временную переменную
    pendingRef.current = { firstName, lastName, phone, adminName }
    spinFnRef.current?.()
  }

  const pendingRef = useRef<{ firstName: string; lastName: string; phone: string; adminName: string } | null>(null)

  const onSpinEnd = useCallback(
    (prize: Prize) => {
      const p = pendingRef.current
      if (p) {
        addSpin({
          id: uid(),
          firstName: p.firstName,
          lastName: p.lastName,
          phone: p.phone,
          prizeLabel: prize.label,
          prizeKind: prize.kind,
          points: prize.kind === 'points' ? prize.points : 0,
          money: prize.kind === 'money' ? prize.money ?? 0 : 0,
          admin: p.adminName,
          ts: Date.now(),
        })
        pendingRef.current = null
      }
      handleSpinEnd(prize)
    },
    [handleSpinEnd],
  )

  const toggleSound = () => {
    const next = !soundOn
    setSoundOn(next)
    setSoundEnabled(next)
  }

  return (
    <div className="cx-page relative flex min-h-dvh flex-col text-slate-100">
      <Snowfall />

      <Header>
        <button
          onClick={toggleSound}
          className="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500"
          aria-label={soundOn ? 'Выключить звук' : 'Включить звук'}
        >
          {soundOn ? '🔊 Звук вкл' : '🔇 Звук выкл'}
        </button>
        <Link
          to="/rating"
          className="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500"
        >
          Рейтинг
        </Link>
        <button
          onClick={() => setAdminOpen(true)}
          className="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500"
        >
          Админ
        </button>
      </Header>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center gap-8 px-4 py-8">
        {/* Таймер: справа от колеса, на уровне его центра (вне потока, чтобы колесо было выше) */}
        <div
          style={{
            position: 'absolute',
            top: 'calc(50% - 82px)',
            left: 'calc(75% + min(155px, calc(25vw - 8px)))',
            transform: 'translate(-50%, -50%)',
            zIndex: 20,
          }}
        >
          <Countdown />
        </div>

        <div className="relative">
          <Wheel
            prizes={prizes}
            onSpinEnd={onSpinEnd}
            registerSpin={registerSpin}
            spinning={spinning}
            setSpinning={setSpinning}
          />
        </div>

        <button
          onClick={() => setDialogOpen(true)}
          disabled={spinning}
          className="rounded-lg bg-cyan-500 px-12 py-4 text-xl font-bold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-cyan-300"
        >
          {spinning ? 'Крутится…' : 'Крутить!'}
        </button>

        <p className="max-w-md text-center text-sm text-slate-500">
          Прокрут подтверждается администратором клуба. Результаты сохраняются и учитываются в рейтинге.
        </p>
      </main>

      {dialogOpen && <SpinDialog onConfirm={handleConfirm} onClose={() => setDialogOpen(false)} />}

      {adminOpen && (
        <AdminPanel
          prizes={prizes}
          onSavePrizes={(next) => {
            setPrizes(next)
            savePrizes(next)
          }}
          onClose={() => setAdminOpen(false)}
        />
      )}

      {result && !spinning && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
          onClick={(e) => e.target === e.currentTarget && setResult(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Результат прокрута"
        >
          <div className="rounded-xl border border-slate-700 bg-slate-900 p-8 text-center shadow-2xl">
            <p className="mb-2 text-sm text-slate-400">Выпал приз:</p>
            <p className="mb-6 text-3xl font-bold" style={{ color: result.color }}>
              {result.label}
            </p>
            <button
              onClick={() => setResult(null)}
              autoFocus
              className="rounded-md bg-cyan-500 px-6 py-2 font-semibold text-slate-950 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300"
            >
              Отлично!
            </button>
          </div>
        </div>
      )}

      <Confetti fire={confettiFire} />
      <IdleVideo />
    </div>
  )
}
