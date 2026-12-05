import { Monitor, Moon, Sun } from 'lucide-react'
import { motion } from 'motion/react'
import { useUiStore, type ThemePref } from '@/stores/ui'
import { useApplyTheme } from '@/hooks/use-media'
import { springSnappy } from '@/animations/presets'
import { cn } from '@/lib/utils'

/**
 * Frosted glass Light/Dark pill switch inspired by the @voicu.design reference:
 * translucent sliding glass orb over Sun ("Light") / Moon ("Dark").
 */
export function GlassThemeSwitch({ className }: { className?: string }) {
  const pref = useUiStore((s) => s.theme)
  const setTheme = useUiStore((s) => s.setTheme)
  const resolved = useApplyTheme()
  const isDark = resolved === 'dark'

  const toggle = () => {
    const next: ThemePref = isDark ? 'light' : 'dark'
    setTheme(next)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      role="switch"
      aria-checked={isDark}
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme (currently ${pref})`}
      className={cn(
        'group relative inline-flex h-9 w-[96px] shrink-0 items-center justify-between rounded-full border p-1 transition-colors duration-300',
        isDark
          ? 'border-white/15 bg-[#0c1c22]/80 text-pearl shadow-[inset_0_2px_8px_rgba(0,0,0,0.6),0_8px_24px_-10px_rgba(0,0,0,0.7)]'
          : 'border-black/10 bg-white/75 text-obsidian shadow-[inset_0_2px_6px_rgba(16,43,54,0.12),0_10px_28px_-12px_rgba(16,43,54,0.28)]',
        className,
      )}
    >
      <span
        className={cn(
          'z-10 flex items-center gap-1 pl-2 text-[11px] font-semibold transition-opacity duration-200',
          isDark ? 'opacity-100 text-silver' : 'opacity-0 pointer-events-none',
        )}
      >
        Dark
      </span>
      <span
        className={cn(
          'z-10 flex items-center gap-1 pr-2 text-[11px] font-semibold transition-opacity duration-200',
          !isDark ? 'opacity-100 text-obsidian/80' : 'opacity-0 pointer-events-none',
        )}
      >
        Light
      </span>
      <motion.span
        layout
        transition={springSnappy}
        className={cn(
          'absolute top-1 grid size-7 place-items-center rounded-full backdrop-blur-md',
          isDark
            ? 'right-1 bg-gradient-to-br from-white/25 to-white/5 text-aurora shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_4px_14px_rgba(55,216,197,0.35)] ring-1 ring-white/25'
            : 'left-1 bg-gradient-to-br from-white to-white/60 text-amber-500 shadow-[inset_0_1px_2px_rgba(255,255,255,0.9),0_4px_12px_rgba(16,43,54,0.22)] ring-1 ring-black/10',
        )}
      >
        {isDark ? <Moon className="size-3.5" aria-hidden /> : <Sun className="size-3.5" aria-hidden />}
      </motion.span>
    </button>
  )
}

/** Compact 3-state theme cycle button for the collapsed sidebar & settings. */
export function ThemeCycleButton({ expanded = false, className }: { expanded?: boolean; className?: string }) {
  const theme = useUiStore((s) => s.theme)
  const setTheme = useUiStore((s) => s.setTheme)
  const order: ThemePref[] = ['dark', 'light', 'system']
  const next = order[(order.indexOf(theme) + 1) % order.length] ?? 'dark'
  const Icon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor
  const label = theme === 'dark' ? 'Dark theme' : theme === 'light' ? 'Light theme' : 'System theme'

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`${label}. Click to switch to ${next}.`}
      className={cn(
        'flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground',
        !expanded && 'w-9 justify-center px-0',
        className,
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {expanded && <span className="truncate">{label}</span>}
    </button>
  )
}
