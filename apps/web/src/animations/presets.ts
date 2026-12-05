import type { Transition, Variants } from 'motion/react'

export const springSnappy: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
  mass: 0.85,
}

export const springSmooth: Transition = {
  type: 'spring',
  stiffness: 280,
  damping: 28,
  mass: 0.95,
}

export const easeExpo: Transition = {
  duration: 0.35,
  ease: [0.16, 1, 0.3, 1],
}

export const pageVariants: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: easeExpo },
  exit: { opacity: 0, y: -6, transition: { duration: 0.16 } },
}

export const staggerContainer: Variants = {
  initial: {},
  animate: {
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.03,
    },
  },
}

export const staggerItem: Variants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: easeExpo },
}
