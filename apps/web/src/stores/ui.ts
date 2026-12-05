import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export type ThemePref = 'dark' | 'light' | 'system'
export type Locale = 'en' | 'hi' | 'kn'

interface UiState {
  theme: ThemePref
  sidebarCollapsed: boolean
  locale: Locale
  setTheme: (t: ThemePref) => void
  toggleSidebar: () => void
  setSidebarCollapsed: (v: boolean) => void
  setLocale: (l: Locale) => void
}

/** Non-sensitive UI preferences only. Medical data never goes in here. */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: 'light',
      sidebarCollapsed: false,
      locale: 'en',
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      setLocale: (locale) => set({ locale }),
    }),
    { name: 'rr-ui', storage: createJSONStorage(() => localStorage) },
  ),
)
