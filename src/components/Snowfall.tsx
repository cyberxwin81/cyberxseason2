import { useEffect, useRef } from 'react'

interface Flake {
  x: number
  y: number
  r: number
  speed: number
  drift: number
  phase: number
  opacity: number
}

/** Снег на весь экран: задний план, не перехватывает клики, не перекрывает интерфейс */
export function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    // при reduced-motion снег рендерится, но реже и медленнее
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    const dpr = window.devicePixelRatio || 1

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width * dpr
      canvas.height = height * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const COUNT = reduced ? 40 : 90
    const flakes: Flake[] = Array.from({ length: COUNT }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1 + Math.random() * 2.6,
      speed: (reduced ? 0.2 : 0.4) + Math.random() * (reduced ? 0.5 : 1.1),
      drift: 0.3 + Math.random() * 0.8,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.25 + Math.random() * 0.55,
    }))

    let raf = 0
    let time = 0

    const animate = () => {
      // самовосстановление размера, если вкладка была скрыта при монтировании
      if (canvas.width === 0 && window.innerWidth > 0) {
        resize()
        // хлопья создавались при нулевом размере — пересеиваем позиции
        for (const f of flakes) {
          f.x = Math.random() * width
          f.y = Math.random() * height
        }
      }
      time += 0.016
      ctx.clearRect(0, 0, width, height)
      for (const f of flakes) {
        f.y += f.speed
        f.x += Math.sin(time * f.drift + f.phase) * 0.4
        if (f.y > height + 6) {
          f.y = -6
          f.x = Math.random() * width
        }
        if (f.x < -6) f.x = width + 6
        if (f.x > width + 6) f.x = -6
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(226, 240, 255, ${f.opacity})`
        ctx.fill()
      }
      raf = requestAnimationFrame(animate)
    }
    raf = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return <canvas ref={canvasRef} className="cx-snow" aria-hidden="true" />
}
