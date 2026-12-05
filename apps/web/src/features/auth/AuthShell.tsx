import * as React from 'react'
import { Link } from 'react-router'
import { Logo } from '@/components/glass/logo'
import { GlassThemeSwitch } from '@/components/glass/theme-toggle'
import { ResearchPrototypeNotice } from '@/components/feedback/states'
import { cn } from '@/lib/utils'

export function AuthShell({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="dark relative flex min-h-dvh flex-col justify-between overflow-hidden bg-[#060D1A] text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
        <div className="grid-fade absolute inset-0 opacity-40" />
        <div className="absolute -left-1/4 top-1/4 h-72 w-[150%] animate-[rr-streak_14s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-[#D6E7F2]/18 to-transparent blur-3xl" />
        <div
          className="absolute -left-1/4 bottom-1/4 h-64 w-[150%] animate-[rr-streak_18s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-[#E4002B]/14 to-transparent blur-3xl"
          style={{ animationDelay: '-6s' }}
        />
        <div className="absolute left-1/2 top-1/2 size-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(214,231,242,0.14),rgba(228,0,43,0.06)_45%,transparent_72%)]" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-5">
        <Link to="/" className="rounded-full focus-visible:outline-none">
          <Logo />
        </Link>
        <GlassThemeSwitch />
      </header>

      <main className={cn('relative z-10 mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-4 py-10', className)}>
        {children}
      </main>

      <footer className="relative z-10 pb-5 text-center">
        <ResearchPrototypeNotice />
      </footer>
    </div>
  )
}
