export interface Prize {
  id: string
  label: string
  /** Вес (шанс выпадения) — чем больше, тем чаще выпадает */
  weight: number
  color: string
  /** points — начисляет баллы; item — физический приз без баллов; money — деньги на баланс */
  kind: 'points' | 'item' | 'money'
  points: number
  /** Сумма в рублях для kind: 'money' */
  money?: number
  /** Выделенный супер-приз: яркая подсветка сектора на колесе */
  highlight?: boolean
}

export interface SpinRecord {
  id: string
  firstName: string
  lastName: string
  phone: string
  prizeLabel: string
  prizeKind: 'points' | 'item' | 'money'
  points: number
  /** Выигранная сумма в рублях для prizeKind: 'money' */
  money?: number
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
  /** Сколько энергетиков выиграл участник */
  energy: number
  /** Сколько рублей на баланс выиграл участник */
  money: number
}
