# RAD-RELAY — Care Without Boundaries

**Reliable, Auditable, Distributed Radiology Relay** — Frontend workspace (`apps/web`).

> **Research prototype · Not for clinical use.** This frontend implements the RAD-RELAY presentation, offline-first transfer UI, standards-aligned DICOM/OHIF integration boundaries, and connected-care support workflows from `RAD_RELAY_Complete_Project_Dossier.pdf`. Backend APIs (FastAPI, Neon PostgreSQL, Redis, Orthanc, MinIO) and ML inference workers (PyTorch/MONAI, U-Net, MedGemma/MedSigLIP) belong to subsequent phases.

## Tech Stack

- **Core**: React 19, TypeScript (strict), Vite 8, Tailwind CSS v4, Radix UI (`shadcn/ui` patterns), Lucide React
- **State & Data**: React Router 8, Zustand, TanStack Query, React Hook Form + Zod
- **3D & Motion**: Three.js, React Three Fiber, Drei, GSAP + ScrollTrigger (landing page), Motion for React (UI transitions)
- **Offline & Auth**: IndexedDB (`idb`), Workbox (`workbox-window`), Firebase Web SDK (adapter ready)
- **Visualisation & Testing**: Recharts, `qrcode.react`, Vitest, Testing Library, Playwright

## Quick Start

```bash
cd apps/web
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. Click **Sign In** → **Enter Demo Workspace** to explore the application using explicitly labelled synthetic demonstration fixtures without a backend server.

## Scripts (`apps/web`)

| Command | Description |
|---|---|
| `npm run dev` | Start Vite development server |
| `npm run build` | Type-check (`tsc -b`) and build production bundle |
| `npm run typecheck` | Run strict TypeScript checking |
| `npm run lint` | Run `oxlint` across `src/` |
| `npm test` | Run Vitest unit & component tests |
| `npm run test:e2e` | Run Playwright end-to-end & viewport overflow tests |

## Project Structure

```text
apps/web/src/
  animations/   # Shared Motion spring presets
  app/          # QueryClient, MotionConfig, Theme & Toaster providers
  components/   # ui/, glass/, navigation/ (DesktopSidebar, MobileDock), feedback/
  features/     # landing, auth, dashboard, woundlens, radiology, imaging, carelink,
                # healthbridge, assistant, schemebridge, communitycare, clinician, security, personal
  hooks/        # Media queries, reduced motion, theme & countdown hooks
  layouts/      # AppLayout (responsive shell + top bar + soft frontend guard)
  lib/          # Env validation, utilities, SHA-256 helper, i18n (en/hi/kn)
  locales/      # English, Hindi, Kannada chrome bundles
  mocks/        # Explicitly labelled synthetic demo fixtures
  routes/       # Lazy-loaded React Router configuration
  scenes/       # Procedural WebGL RAD-RELAY Medical Intelligence Core + fallback
  services/     # Typed FastAPI client, TanStack queries, Firebase adapter, IndexedDB queue
  stores/       # Zustand stores (ui, session, connectivity)
  styles/       # Design tokens and liquid-glass CSS utilities
  tests/        # Vitest setup and unit/component specs
  types/        # Domain & API TypeScript interfaces
```

## Documentation

- [Design System](docs/DESIGN_SYSTEM.md)
- [API Integration Contracts](docs/API_INTEGRATION.md)
- [Frontend Implementation Status](FRONTEND_STATUS.md)
