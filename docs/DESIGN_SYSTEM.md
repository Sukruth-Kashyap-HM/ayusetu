# RAD-RELAY Design System

Language: **Cinematic Healthcare Intelligence + Liquid Glass + Human-Centred Minimalism**.

## Colour Tokens (`apps/web/src/styles/globals.css`)

| Token | Hex | Role |
|---|---|---|
| `--rr-obsidian` | `#07161C` | Dark canvas background |
| `--rr-ocean` | `#102B36` | Elevated dark surfaces & muted containers |
| `--rr-aurora` | `#37D8C5` | Signature brand accent (darkened to `#0F9E8E` for AA contrast on light backgrounds) |
| `--rr-electric` | `#398CFF` | Supporting data & orbital highlight |
| `--rr-pearl` | `#F4F8FF` | Light canvas background / dark primary foreground |
| `--rr-silver` | `#A4B8BE` | Muted text & technical borders |
| `--rr-success` | `#22C55E` | Verified integrity, completed acknowledgement |
| `--rr-warning` | `#F59E0B` | Offline queue, pauses, mandatory AI/research disclaimers |
| `--rr-error` | `#EF4444` | Integrity failures, denied access, validation errors |

## Typography

- **Display headings**: `Space Grotesk Variable` (`--font-display`)
- **UI & clinical body**: `Plus Jakarta Sans Variable` (`--font-sans`)
- **Technical IDs, DICOM UIDs & SHA-256 digests**: `JetBrains Mono Variable` (`--font-mono`)

## Surface Discipline

- `.glass` / `.glass-strong`: Reserved for navigation chrome, auth cards, dialogs, and hero callouts.
- `.surface-solid`: Used for clinical data, tables, and dense clinician/facility workspaces so medical text remains legible at full contrast.
- `.glow-border`: Illuminated gradient hairline ring for frosted authentication cards.

## Motion Separation

- **GSAP + ScrollTrigger**: Used exclusively for scroll-driven chapter progress and reveals on the Landing Page.
- **Motion for React**: Used exclusively for application UI micro-interactions (expandable sidebar, floating mobile dock, login/signup morph, OTP convergence, tabs, and page transitions).
- **Reduced motion**: Honoured globally via CSS `@media (prefers-reduced-motion: reduce)`, `<MotionConfig reducedMotion="user">`, and the static SVG fallback for the 3D scene.
