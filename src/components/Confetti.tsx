import { useEffect, useRef } from 'react'

interface Rocket {
  x: number
  y: number
  vx: number
  vy: number
  color: string
  fuse: number // ms до взрыва
  born: number
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  color: string
  size: number
  life: number
  maxLife: number
}

interface Flash {
  x: number
  y: number
  life: number
  maxLife: number
}

const PALETTE = ['#22d3ee', '#f43f5e', '#facc15', '#ffffff', '#fb923c', '#a5f3fc', '#f472b6']

/** Салют: серия ракет, яркие вспышки и плотные веера искр (~6 с) поверх всего экрана */
export function Confetti({ fire }: { fire: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!fire) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = window.innerWidth
    canvas.height = window.innerHeight

    const start = performance.now()
    const rockets: Rocket[] = []
    const sparks: Spark[] = []
    const flashes: Flash[] = []
    const bursts = 9 // залпов за всё время

    const launch = (now: number) => {
      rockets.push({
        x: canvas.width * (0.12 + Math.random() * 0.76),
        y: canvas.height + 10,
        vx: (Math.random() - 0.5) * 2,
        vy: -(7.5 + Math.random() * 3.5),
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        fuse: 400 + Math.random() * 500,
        born: now,
      })
    }

    const explode = (r: Rocket) => {
      flashes.push({ x: r.x, y: r.y, life: 0, maxLife: 260 })
      // основной веер
      const n = 70 + Math.floor(Math.random() * 40)
      for (let i = 0; i < n; i++) {
        const angle = (i / n) * Math.PI * 2 + Math.random() * 0.1
        const speed = 2.5 + Math.random() * 5.5
        sparks.push({
          x: r.x, y: r.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: Math.random() < 0.8 ? r.color : '#ffffff',
          size: 1.8 + Math.random() * 1.6,
          life: 0,
          maxLife: 1000 + Math.random() * 1100,
        })
      }
      // медленное золотое кольцо-«дождь»
      const m = 34
      for (let i = 0; i < m; i++) {
        const angle = (i / m) * Math.PI * 2
        sparks.push({
          x: r.x, y: r.y,
          vx: Math.cos(angle) * (1 + Math.random()),
          vy: Math.sin(angle) * (1 + Math.random()) - 1,
          color: '#fde047',
          size: 1.5 + Math.random() * 1.2,
          life: 0,
          maxLife: 1500 + Math.random() * 800,
        })
      }
    }

    launch(start)
    const launchTimer = setInterval(() => {
      const now = performance.now()
      if (rockets.length < bursts && now - start < 3400) launch(now)
      else clearInterval(launchTimer)
    }, 380)

    let raf: number
    const animate = (now: number) => {
      const elapsed = now - start
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.globalCompositeOperation = 'lighter' // аддитивное смешение — искры дают свечение
      let alive = false

      for (const r of rockets) {
        alive = true
        r.x += r.vx
        r.y += r.vy
        ctx.fillStyle = r.color
        ctx.globalAlpha = 1
        ctx.fillRect(r.x - 1.5, r.y - 1.5, 3, 10)
        if (now - r.born > r.fuse || r.y < canvas.height * 0.16) explode(r)
      }

      for (const f of flashes) {
        f.life += 16.7
        if (f.life >= f.maxLife) continue
        alive = true
        const t = f.life / f.maxLife
        const rr = 12 + t * 90
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rr)
        g.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - t)})`)
        g.addColorStop(0.4, `rgba(255,240,180,${0.5 * (1 - t)})`)
        g.addColorStop(1, 'rgba(255,240,180,0)')
        ctx.globalAlpha = 1
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(f.x, f.y, rr, 0, Math.PI * 2)
        ctx.fill()
      }

      for (const s of sparks) {
        s.life += 16.7
        if (s.life >= s.maxLife) continue
        alive = true
        s.vy += 0.055
        s.vx *= 0.984
        s.vy *= 0.984
        s.x += s.vx
        s.y += s.vy
        const fade = 1 - s.life / s.maxLife
        const flick = Math.random() < 0.2 ? 0.35 : 1
        ctx.globalAlpha = Math.min(1, fade * 1.4) * flick
        ctx.fillStyle = s.color
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.size * (0.6 + fade * 0.8), 0, Math.PI * 2)
        ctx.fill()
      }

      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'

      if ((alive || elapsed < 5500) && elapsed < 9000) {
        raf = requestAnimationFrame(animate)
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
      }
    }
    raf = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(raf)
      clearInterval(launchTimer)
    }
  }, [fire])

  if (!fire) return null
  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 40 }}
      aria-hidden
    />
  )
}
