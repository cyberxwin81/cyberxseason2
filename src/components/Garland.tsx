/** Гирлянда: провод с провисом и светящиеся лампочки поверх шапки.
 *  Чистый SVG + CSS, не перехватывает клики. */
const COLORS = ['#f43f5e', '#22d3ee', '#a3e635', '#facc15', '#fb923c']

export function Garland({ bulbs = 14 }: { bulbs?: number }) {
  const w = 1200
  const h = 42
  const wireY = 6
  const sag = 24

  // точки на параболе провода
  const points = Array.from({ length: bulbs }, (_, i) => {
    const t = (i + 0.5) / bulbs
    const x = t * w
    const y = wireY + sag * 4 * t * (1 - t)
    return { x, y, color: COLORS[i % COLORS.length], delay: `${(i * 0.17).toFixed(2)}s` }
  })

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute left-0 top-0 h-[42px] w-full"
      aria-hidden="true"
    >
      <path
        d={`M 0 ${wireY} Q ${w / 2} ${wireY + sag * 2} ${w} ${wireY}`}
        fill="none"
        stroke="#334155"
        strokeWidth="1.5"
      />
      {points.map((p, i) => (
        <g key={i}>
          <line x1={p.x} y1={p.y} x2={p.x} y2={p.y + 5} stroke="#334155" strokeWidth="1.5" />
          <circle cx={p.x} cy={p.y + 8.5} r="8" fill={p.color} opacity="0.18" />
          <circle className="cx-bulb" style={{ animationDelay: p.delay }} cx={p.x} cy={p.y + 8.5} r="3.5" fill={p.color} />
        </g>
      ))}
    </svg>
  )
}
