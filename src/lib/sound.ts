let ctx: AudioContext | null = null
let enabled = true

export function setSoundEnabled(value: boolean) {
  enabled = value
}

export function isSoundEnabled(): boolean {
  return enabled
}

function ensureContext(): AudioContext | null {
  if (!enabled) return null
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function beep(freq: number, duration: number, type: OscillatorType = 'square', volume = 0.05, when = 0) {
  const audio = ensureContext()
  if (!audio) return
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(volume, audio.currentTime + when)
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + when + duration)
  osc.connect(gain)
  gain.connect(audio.destination)
  osc.start(audio.currentTime + when)
  osc.stop(audio.currentTime + when + duration)
}

/** Тик при проходе сектора мимо указателя */
export function playTick() {
  beep(950, 0.03, 'square', 0.04)
}

/** Фанфары при выигрыше */
export function playFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((n, i) => beep(n, 0.35, 'triangle', 0.08, i * 0.14))
  beep(1046.5, 0.6, 'triangle', 0.1, notes.length * 0.14)
}
