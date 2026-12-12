import { useEffect, useRef, useState } from 'react'

// Порядок роликов: 1 → 2 → 1 → 3 → по кругу
const VIDEOS = [
  'assets/idle/video1.mp4',
  'assets/idle/video2.mp4',
  'assets/idle/video1.mp4',
  'assets/idle/video3.mp4',
]
const IDLE_MS = 30000

export function IdleVideo() {
  const [visible, setVisible] = useState(false)
  const [cycleIndex, setCycleIndex] = useState(0)
  const visibleRef = useRef(false)
  const lastActivityRef = useRef(Date.now())
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    visibleRef.current = visible
  }, [visible])

  // отслеживание активности: любой клик/касание/клавиша сбрасывает таймер неактивности
  useEffect(() => {
    const activity = () => {
      lastActivityRef.current = Date.now()
    }
    const events: (keyof WindowEventMap)[] = ['click', 'keydown', 'touchstart', 'pointerdown']
    events.forEach((e) => window.addEventListener(e, activity, { passive: true }))
    const timer = setInterval(() => {
      if (!visibleRef.current && Date.now() - lastActivityRef.current >= IDLE_MS) {
        setVisible(true)
      }
    }, 1000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, activity))
      clearInterval(timer)
    }
  }, [])

  // пока видео на экране — любой клик в любом месте скрывает его,
  // первый клик «будящий», не должен попадать в элементы страницы
  useEffect(() => {
    if (!visible) return
    const hide = (e: Event) => {
      e.preventDefault()
      e.stopPropagation()
      videoRef.current?.pause()
      setVisible(false)
      lastActivityRef.current = Date.now()
    }
    const events: (keyof WindowEventMap)[] = ['click', 'keydown', 'touchstart']
    events.forEach((e) => window.addEventListener(e, hide, { capture: true }))
    return () => {
      events.forEach((e) => window.removeEventListener(e, hide, { capture: true }))
    }
  }, [visible])

  if (!visible) return null

  const advance = () => setCycleIndex((i) => (i + 1) % VIDEOS.length)

  return (
    <div className="fixed inset-0 z-[9999] bg-black" style={{ cursor: 'none' }}>
      <video
        ref={videoRef}
        src={VIDEOS[cycleIndex]}
        className="h-full w-full object-contain"
        autoPlay
        playsInline
        onEnded={advance}
        onError={advance}
        onCanPlay={(e) => {
          const v = e.currentTarget
          // пробуем со звуком; если браузер блокирует — проигрываем без звука
          v.muted = false
          v.play().catch(() => {
            v.muted = true
            v.play().catch(() => {})
          })
        }}
      />
    </div>
  )
}
