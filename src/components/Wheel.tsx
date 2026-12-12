import { useEffect, useRef, useCallback } from 'react'
import type { Prize } from '@/types'
import { playTick } from '@/lib/sound'

interface WheelProps {
  prizes: Prize[]
  size?: number
  /** вызывается после остановки колеса с выпавшим призом */
  onSpinEnd: (prize: Prize) => void
  /** регистрирует функцию запуска; родитель вызывает её по кнопке */
  registerSpin: (fn: () => void) => void
  spinning: boolean
  setSpinning: (v: boolean) => void
}

const POINTER_ANGLE = -Math.PI / 2 // указатель сверху
const SPIN_DURATION = 4600 // мс
const HUB_RATIO = 0.34 // центральный круг относительно радиуса колеса

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

/** осветляет/затемняет hex-цвет на процент (-100..100) */
function shade(hex: string, percent: number): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  const r = clamp((n >> 16) + (255 * percent) / 100)
  const g = clamp(((n >> 8) & 0xff) + (255 * percent) / 100)
  const b = clamp((n & 0xff) + (255 * percent) / 100)
  return `rgb(${r},${g},${b})`
}

export function Wheel({ prizes, size = 620, onSpinEnd, registerSpin, spinning, setSpinning }: WheelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rotationRef = useRef(0)
  const rafRef = useRef<number | null>(null)
  const logoRef = useRef<HTMLImageElement | null>(null)
  const prizesRef = useRef(prizes)
  prizesRef.current = prizes

  // секторы визуально равные; веса влияют только на вероятность выпадения
  const segments = (() => {
    const span = (Math.PI * 2) / prizes.length
    return prizes.map((p, i) => {
      const start = i * span
      return { prize: p, start, end: start + span, center: start + span / 2, span }
    })
  })()

  const draw = useCallback(
    (rotation: number) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const dpr = window.devicePixelRatio || 1
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      canvas.width = size * dpr
      canvas.height = size * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const c = size / 2
      // колесо меньше канваса — гало помещается целиком и не обрезается краем
      const radius = c - 70
      const hubRadius = radius * HUB_RATIO

      ctx.clearRect(0, 0, size, size)

      // мягкое гало вокруг колеса — плавное, почти незаметное
      const halo = ctx.createRadialGradient(c, c, radius - 20, c, c, radius + 60)
      halo.addColorStop(0, 'rgba(34, 211, 238, 0)')
      halo.addColorStop(0.6, 'rgba(34, 211, 238, 0.14)')
      halo.addColorStop(1, 'rgba(34, 211, 238, 0)')
      ctx.beginPath()
      ctx.arc(c, c, radius + 60, 0, Math.PI * 2)
      ctx.fillStyle = halo
      ctx.fill()

      // базовый диск — тёмный металл с бликом
      const discGrad = ctx.createRadialGradient(c - radius * 0.3, c - radius * 0.3, radius * 0.2, c, c, radius + 16)
      discGrad.addColorStop(0, '#263556')
      discGrad.addColorStop(0.55, '#141d33')
      discGrad.addColorStop(1, '#0a0f1c')
      ctx.beginPath()
      ctx.arc(c, c, radius + 16, 0, Math.PI * 2)
      ctx.fillStyle = discGrad
      ctx.fill()

      // секторы с радиальным градиентом + блик-бевел у внешнего края
      segments.forEach((seg) => {
        const hot = !!seg.prize.highlight
        const grad = ctx.createRadialGradient(c, c, hubRadius, c, c, radius)
        if (hot) {
          // супер-приз: яркое золото с сильным свечением
          grad.addColorStop(0, '#fff3b0')
          grad.addColorStop(0.6, '#ffd700')
          grad.addColorStop(1, '#c98f00')
        } else {
          grad.addColorStop(0, shade(seg.prize.color, 8))
          grad.addColorStop(0.75, shade(seg.prize.color, -18))
          grad.addColorStop(1, shade(seg.prize.color, -34))
        }
        ctx.save()
        if (hot) {
          ctx.shadowColor = 'rgba(255, 215, 0, 0.85)'
          ctx.shadowBlur = 28
        }
        ctx.beginPath()
        ctx.moveTo(c, c)
        ctx.arc(c, c, radius, seg.start + rotation, seg.end + rotation)
        ctx.closePath()
        ctx.fillStyle = grad
        ctx.fill()
        ctx.restore()
        // светлая граница сектора (у супер-приза — золотая)
        ctx.lineWidth = hot ? 4 : 3
        ctx.strokeStyle = hot ? 'rgba(255, 236, 150, 0.95)' : 'rgba(8, 12, 22, 0.9)'
        ctx.stroke()

        // подпись: технический шрифт с контуром и свечением
        ctx.save()
        ctx.translate(c, c)
        ctx.rotate(seg.center + rotation)
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        const maxText = radius - 30
        const fontSize = (prizes.length > 8 ? 17 : 19) + (hot ? 3 : 0)
        ctx.font = `${hot ? 800 : 700} ${fontSize}px Orbitron, system-ui, sans-serif`
        ctx.lineWidth = hot ? 6 : 4
        ctx.lineJoin = 'round'
        ctx.strokeStyle = 'rgba(5, 8, 15, 0.9)'
        ctx.shadowColor = hot ? 'rgba(255, 215, 0, 0.9)' : 'rgba(148, 197, 255, 0.35)'
        ctx.shadowBlur = hot ? 14 : 5
        ctx.strokeText(seg.prize.label, maxText, 0, maxText - hubRadius - 22)
        ctx.fillStyle = hot ? '#fffbe6' : '#f1f5f9'
        ctx.fillText(seg.prize.label, maxText, 0, maxText - hubRadius - 22)
        ctx.restore()
      })

      // внутренняя неоновая кромка у обода (под секторами не видна, даёт глубину вместе с внешней)
      ctx.beginPath()
      ctx.arc(c, c, radius - 1, 0, Math.PI * 2)
      ctx.lineWidth = 2
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)'
      ctx.stroke()

      // обод: металлическое кольцо
      const rimGrad = ctx.createLinearGradient(c - radius, c - radius, c + radius, c + radius)
      rimGrad.addColorStop(0, '#33456e')
      rimGrad.addColorStop(0.5, '#141f36')
      rimGrad.addColorStop(1, '#33456e')
      ctx.beginPath()
      ctx.arc(c, c, radius + 9, 0, Math.PI * 2)
      ctx.lineWidth = 17
      ctx.strokeStyle = rimGrad
      ctx.stroke()
      // внешняя неоновая кромка
      ctx.beginPath()
      ctx.arc(c, c, radius + 17, 0, Math.PI * 2)
      ctx.lineWidth = 2
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.7)'
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(c, c, radius + 20, 0, Math.PI * 2)
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)'
      ctx.stroke()

      // засечки между секторами на ободе
      segments.forEach((seg) => {
        const a = seg.start + rotation
        const x0 = c + (radius + 1) * Math.cos(a)
        const y0 = c + (radius + 1) * Math.sin(a)
        const x1 = c + (radius + 17) * Math.cos(a)
        const y1 = c + (radius + 17) * Math.sin(a)
        ctx.beginPath()
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y1)
        ctx.lineWidth = 1.5
        ctx.strokeStyle = 'rgba(148, 197, 255, 0.4)'
        ctx.stroke()
      })

      // заклёпки на ободе с подсветкой
      segments.forEach((seg) => {
        const a = seg.center + rotation
        const x = c + (radius + 9) * Math.cos(a)
        const y = c + (radius + 9) * Math.sin(a)
        const rivet = ctx.createRadialGradient(x - 1, y - 1, 0.5, x, y, 4.5)
        rivet.addColorStop(0, '#cbd5e1')
        rivet.addColorStop(0.6, '#64748b')
        rivet.addColorStop(1, '#1e293b')
        ctx.beginPath()
        ctx.arc(x, y, 4.5, 0, Math.PI * 2)
        ctx.fillStyle = rivet
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#0b1120'
        ctx.stroke()
      })

      // центральный круг: металлическое кольцо с логотипом (не вращается)
      ctx.save()
      ctx.shadowColor = 'rgba(34, 211, 238, 0.35)'
      ctx.shadowBlur = 14
      ctx.beginPath()
      ctx.arc(c, c, hubRadius, 0, Math.PI * 2)
      const hubGrad = ctx.createRadialGradient(c - hubRadius * 0.3, c - hubRadius * 0.3, hubRadius * 0.1, c, c, hubRadius)
      hubGrad.addColorStop(0, '#2b3a5e')
      hubGrad.addColorStop(0.6, '#131d33')
      hubGrad.addColorStop(1, '#0a0f1c')
      ctx.fillStyle = hubGrad
      ctx.fill()
      ctx.restore()
      // внешняя кромка хаба
      ctx.beginPath()
      ctx.arc(c, c, hubRadius, 0, Math.PI * 2)
      ctx.lineWidth = 3
      ctx.strokeStyle = 'rgba(148, 197, 255, 0.8)'
      ctx.stroke()
      // внутренний декоративный ободчик
      ctx.beginPath()
      ctx.arc(c, c, hubRadius - 8, 0, Math.PI * 2)
      ctx.lineWidth = 1.5
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.4)'
      ctx.stroke()

      const logo = logoRef.current
      if (logo && logo.complete && logo.naturalWidth > 0) {
        ctx.save()
        ctx.beginPath()
        ctx.arc(c, c, hubRadius - 5, 0, Math.PI * 2)
        ctx.clip()
        const scale = ((hubRadius - 5) * 2) / Math.max(logo.naturalWidth, logo.naturalHeight)
        const lw = logo.naturalWidth * scale
        const lh = logo.naturalHeight * scale
        ctx.drawImage(logo, c - lw / 2, c - lh / 2, lw, lh)
        ctx.restore()
      } else {
        ctx.fillStyle = '#e6ecf5'
        ctx.font = 'bold 18px system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('CyberX', c, c)
      }

      // указатель внутри колеса: остриём вниз к центру, у внутренней кромки обода
      const ptrTipY = c - radius + 18
      const ptrBaseY = ptrTipY - 36
      ctx.save()
      ctx.shadowColor = 'rgba(165, 243, 252, 0.6)'
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.moveTo(c, ptrTipY)
      ctx.lineTo(c - 16, ptrBaseY)
      ctx.lineTo(c + 16, ptrBaseY)
      ctx.closePath()
      ctx.fillStyle = '#a5f3fc'
      ctx.fill()
      ctx.restore()
      // крепление указателя
      ctx.beginPath()
      ctx.arc(c, ptrBaseY - 4, 5, 0, Math.PI * 2)
      ctx.fillStyle = '#334155'
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = '#a5f3fc'
      ctx.stroke()
    },
    [segments, size],
  )

  // загрузка логотипа центрального круга
  useEffect(() => {
    const img = new Image()
    img.src = 'assets/logo-center.png'
    img.onload = () => {
      logoRef.current = img
      draw(rotationRef.current)
    }
    img.onerror = () => {
      logoRef.current = null
      draw(rotationRef.current)
    }
    // перерисовка, когда Orbitron догрузится — подписи призов рисуются техническим шрифтом
    let alive = true
    document.fonts.ready.then(() => {
      if (alive) draw(rotationRef.current)
    })
    return () => {
      alive = false
    }
  }, [draw])

  useEffect(() => {
    draw(rotationRef.current)
  }, [draw])

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const spin = useCallback(() => {
    if (spinning) return
    setSpinning(true)

    const list = prizesRef.current
    const total = list.reduce((s, p) => s + Math.max(0, p.weight), 0) || 1

    // взвешенный случайный выбор победителя
    let roll = Math.random() * total
    let winnerIndex = 0
    for (let i = 0; i < list.length; i++) {
      roll -= Math.max(0, list[i].weight)
      if (roll <= 0) {
        winnerIndex = i
        break
      }
    }
    const winner = list[winnerIndex]

    // секторы равные — центр сектора победителя считается напрямую
    const span = (Math.PI * 2) / list.length
    const center = winnerIndex * span + span / 2

    // целевой поворот: центр сектора победителя оказывается под указателем,
    // с небольшим случайным смещением внутри сектора
    const jitter = (Math.random() * 2 - 1) * span * 0.28
    const targetMod = (POINTER_ANGLE - center - jitter + Math.PI * 2 * 1000) % (Math.PI * 2)
    const currentMod = ((rotationRef.current % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
    const extraTurns = 6 + Math.floor(Math.random() * 3)
    let delta = targetMod - currentMod
    if (delta < 0) delta += Math.PI * 2
    delta += extraTurns * Math.PI * 2

    const startRotation = rotationRef.current
    const startTime = performance.now()
    const twoPi = Math.PI * 2
    let lastSegIndex = -1

    const animate = (now: number) => {
      const t = Math.min(1, (now - startTime) / SPIN_DURATION)
      const rotation = startRotation + delta * easeOutCubic(t)
      rotationRef.current = rotation
      draw(rotation)

      // тик при смене сектора под указателем
      const ptr = (((POINTER_ANGLE - rotation) % twoPi) + twoPi) % twoPi
      const segIdx = Math.min(list.length - 1, Math.floor(ptr / span))
      if (segIdx !== lastSegIndex) {
        lastSegIndex = segIdx
        if (t < 1) playTick()
      }

      if (t < 1) {
        rafRef.current = requestAnimationFrame(animate)
      } else {
        setSpinning(false)
        onSpinEnd(winner)
      }
    }

    rafRef.current = requestAnimationFrame(animate)
  }, [spinning, setSpinning, onSpinEnd, draw])

  useEffect(() => {
    registerSpin(spin)
  }, [registerSpin, spin])

  return (
    <canvas
      ref={canvasRef}
      style={{ width: 'min(620px, calc(100vw - 32px))', height: 'auto' }}
      aria-label="Колесо фортуны"
    />
  )
}
