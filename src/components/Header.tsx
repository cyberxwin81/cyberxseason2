import type { ReactNode } from 'react'
import { Garland } from '@/components/Garland'

interface HeaderProps {
  children?: ReactNode
}

export function Header({ children }: HeaderProps) {
  return (
    <header className="relative z-10 border-b border-slate-800/80 bg-slate-950/60 pt-10 backdrop-blur-sm">
      <Garland />
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3">
        <div className="flex items-center gap-4">
          <img
            src="assets/logo-header.png"
            alt="CyberX Community"
            className="h-10 w-auto"
          />
          <span className="hidden h-8 w-px bg-slate-700 sm:block" aria-hidden />
          <h1 className="font-display text-lg font-extrabold tracking-widest sm:text-xl">
            <span className="cx-neon-red">SEASON 2:</span>{' '}
            <span className="cx-neon-cyan">КИБЕРЗИМА</span>
          </h1>
        </div>
        {children && <nav className="flex items-center gap-2">{children}</nav>}
      </div>
    </header>
  )
}
