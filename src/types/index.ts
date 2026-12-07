export interface Prize {
  id: string
  label: string
  /** Вес (шанс выпадения) — чем больше, тем чаще выпадает */
  weight: number
  color: string
  /** points — начисляет баллы; item — физический приз без баллов */
  kind: 'points' | 'item'
  points: number
}

export interface SpinRecord {
  id: string
  firstName: string
  lastName: string
  phone: string
  prizeLabel: string
  prizeKind: 'points' | 'item'
  points: number
  /** Кто активировал прокрут (по паролю) */
  admin?: string
  ts: number
}

export interface RatingRow {
  firstName: string
  lastName: string
  phone: string
  spins: number
  totalPoints: number
}
