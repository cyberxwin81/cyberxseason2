import { useState } from 'react'
import { spinAdminByPassword, findParticipant, isValidPhone, normalizePhone, lockSecondsLeft, registerFail, resetFails } from '@/lib/storage'

interface SpinDialogProps {
  onConfirm: (firstName: string, lastName: string, phone: string, adminName: string) => void
  onClose: () => void
}

/** Оставляет в поле только цифры после префикса +7; стирание префикса запрещено */
function toPhoneValue(raw: string): string {
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('7') || digits.startsWith('8')) digits = digits.slice(1)
  return '+7' + digits.slice(0, 10)
}

export function SpinDialog({ onConfirm, onClose }: SpinDialogProps) {
  const [phone, setPhone] = useState('+7')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const phoneDigits = phone.replace(/\D/g, '').slice(-10)
  const known = phoneDigits.length >= 6 ? findParticipant(phoneDigits) : null
  const isNewParticipant = phoneDigits.length >= 10 && !known

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const locked = lockSecondsLeft('spin')
    if (locked > 0) {
      setError(`Слишком много попыток. Повторите через ${locked} сек.`)
      return
    }
    if (!isValidPhone(phone) || phoneDigits.length < 10) {
      setError('Введите корректный номер телефона (10 цифр после +7)')
      return
    }
    if (isNewParticipant && (!firstName.trim() || !lastName.trim())) {
      setError('Новый участник: введите имя и фамилию')
      return
    }
    const adminName = await spinAdminByPassword(password)
    if (!adminName) {
      const lock = registerFail('spin')
      setError(lock > 0 ? `Слишком много попыток. Повторите через ${lock} сек.` : 'Неверный пароль администратора')
      return
    }
    resetFails('spin')
    const fn = known ? known.firstName : firstName.trim()
    const ln = known ? known.lastName : lastName.trim()
    onConfirm(fn, ln, normalizePhone(phone), adminName)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Данные участника"
    >
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h2 className="mb-4 text-lg font-bold text-slate-100">Данные участника</h2>

        <label className="mb-3 block text-sm text-slate-300">
          Телефон
          <input
            autoFocus
            value={phone}
            onChange={(e) => {
              setPhone(toPhoneValue(e.target.value))
              setError('')
            }}
            className="mt-1 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-slate-100 outline-none focus:border-cyan-400"
            placeholder="+7 9123456789"
            inputMode="tel"
          />
        </label>

        {known && (
          <p className="mb-3 rounded-md border border-lime-500/40 bg-lime-500/10 px-3 py-2 text-sm text-lime-300">
            Участник найден: <b>{known.firstName} {known.lastName}</b>
          </p>
        )}

        {isNewParticipant && (
          <>
            <p className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300">
              Новый участник — нужны имя и фамилия
            </p>
            <label className="mb-3 block text-sm text-slate-300">
              Имя
              <input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-slate-100 outline-none focus:border-cyan-400"
                placeholder="Иван"
              />
            </label>
            <label className="mb-3 block text-sm text-slate-300">
              Фамилия
              <input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-slate-100 outline-none focus:border-cyan-400"
                placeholder="Иванов"
              />
            </label>
          </>
        )}

        <label className="mb-4 block text-sm text-slate-300">
          Пароль администратора
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-slate-100 outline-none focus:border-cyan-400"
            placeholder="••••"
          />
        </label>

        {error && <p className="mb-3 text-sm text-red-400">{error}</p>}

        <div className="flex gap-3">
          <button
            type="submit"
            className="flex-1 rounded-md bg-cyan-500 px-4 py-2 font-semibold text-slate-950 transition hover:bg-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-300"
          >
            Крутить!
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-600 px-4 py-2 text-slate-300 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500"
          >
            Отмена
          </button>
        </div>
      </form>
    </div>
  )
}
