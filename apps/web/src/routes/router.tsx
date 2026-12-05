import * as React from 'react'
import { createBrowserRouter, Link } from 'react-router'
import { AppLayout } from '@/layouts/AppLayout'
import { Skeleton } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'

const LandingPage = React.lazy(() => import('@/features/landing/LandingPage').then((m) => ({ default: m.LandingPage })))
const AuthPage = React.lazy(() => import('@/features/auth/AuthPage').then((m) => ({ default: m.AuthPage })))
const VerifyOtpPage = React.lazy(() => import('@/features/auth/VerifyOtpPage').then((m) => ({ default: m.VerifyOtpPage })))
const ForgotPasswordPage = React.lazy(() => import('@/features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })))
const DashboardPage = React.lazy(() => import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const WoundLensPage = React.lazy(() => import('@/features/woundlens/WoundLensPage').then((m) => ({ default: m.WoundLensPage })))
const RadiologyPage = React.lazy(() => import('@/features/radiology/RadiologyPage').then((m) => ({ default: m.RadiologyPage })))
const ImagingViewerPage = React.lazy(() => import('@/features/imaging/ImagingViewerPage').then((m) => ({ default: m.ImagingViewerPage })))
const CareLinkPage = React.lazy(() => import('@/features/carelink/CareLinkPage').then((m) => ({ default: m.CareLinkPage })))
const HealthBridgePage = React.lazy(() => import('@/features/healthbridge/HealthBridgePage').then((m) => ({ default: m.HealthBridgePage })))
const AssistantPage = React.lazy(() => import('@/features/assistant/AssistantPage').then((m) => ({ default: m.AssistantPage })))
const SchemeBridgePage = React.lazy(() => import('@/features/schemebridge/SchemeBridgePage').then((m) => ({ default: m.SchemeBridgePage })))
const CommunityCarePage = React.lazy(() => import('@/features/communitycare/CommunityCarePage').then((m) => ({ default: m.CommunityCarePage })))
const ClinicianWorkspacePage = React.lazy(() => import('@/features/clinician/ClinicianWorkspacePage').then((m) => ({ default: m.ClinicianWorkspacePage })))
const FacilityWorkspacePage = React.lazy(() => import('@/features/clinician/FacilityWorkspacePage').then((m) => ({ default: m.FacilityWorkspacePage })))
const SpecialistsPage = React.lazy(() => import('@/features/clinician/SpecialistsPage').then((m) => ({ default: m.SpecialistsPage })))
const MobileCameraPairPage = React.lazy(() => import('@/features/carelink/MobileCameraPairPage').then((m) => ({ default: m.MobileCameraPairPage })))
const LegalPage = React.lazy(() => import('@/features/legal/LegalPages').then((m) => ({ default: m.LegalPage })))
const PrivacySecurityPage = React.lazy(() => import('@/features/security/PrivacySecurityPage').then((m) => ({ default: m.PrivacySecurityPage })))
const AppointmentsPage = React.lazy(() => import('@/features/personal/PersonalPages').then((m) => ({ default: m.AppointmentsPage })))
const GoalsPage = React.lazy(() => import('@/features/personal/PersonalPages').then((m) => ({ default: m.GoalsPage })))
const NotificationsPage = React.lazy(() => import('@/features/personal/PersonalPages').then((m) => ({ default: m.NotificationsPage })))
const ProfilePage = React.lazy(() => import('@/features/personal/PersonalPages').then((m) => ({ default: m.ProfilePage })))
const SettingsPage = React.lazy(() => import('@/features/personal/PersonalPages').then((m) => ({ default: m.SettingsPage })))

function PageFallback() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-8">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-44 w-full" />
      <Skeleton className="h-44 w-full" />
    </div>
  )
}

function withSuspense(node: React.ReactNode) {
  return <React.Suspense fallback={<PageFallback />}>{node}</React.Suspense>
}

function NotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground">
      <p className="eyebrow">404 · Route not found</p>
      <h1 className="font-display text-3xl font-semibold">Page not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">The requested AYUSETHU route does not exist or requires sign-in.</p>
      <div className="flex gap-3">
        <Button variant="outline" asChild>
          <Link to="/">Landing page</Link>
        </Button>
        <Button asChild>
          <Link to="/app">Open Dashboard</Link>
        </Button>
      </div>
    </div>
  )
}

export const router = createBrowserRouter([
  { path: '/', element: withSuspense(<LandingPage />) },
  { path: '/auth/login', element: withSuspense(<AuthPage />) },
  { path: '/auth/signup', element: withSuspense(<AuthPage />) },
  { path: '/auth/verify-otp', element: withSuspense(<VerifyOtpPage />) },
  { path: '/auth/forgot-password', element: withSuspense(<ForgotPasswordPage />) },
  {
    path: '/app',
    element: <AppLayout />,
    children: [
      { index: true, element: withSuspense(<DashboardPage />) },
      { path: 'woundlens', element: withSuspense(<WoundLensPage />) },
      { path: 'radiology', element: withSuspense(<RadiologyPage />) },
      { path: 'viewer', element: withSuspense(<ImagingViewerPage />) },
      { path: 'assistant', element: withSuspense(<AssistantPage />) },
      { path: 'carelink', element: withSuspense(<CareLinkPage />) },
      { path: 'healthbridge', element: withSuspense(<HealthBridgePage />) },
      { path: 'schemebridge', element: withSuspense(<SchemeBridgePage />) },
      { path: 'communitycare', element: withSuspense(<CommunityCarePage />) },
      { path: 'clinician', element: withSuspense(<ClinicianWorkspacePage />) },
      { path: 'facility', element: withSuspense(<FacilityWorkspacePage />) },
      { path: 'specialists', element: withSuspense(<SpecialistsPage />) },
      { path: 'privacy', element: withSuspense(<PrivacySecurityPage />) },
      { path: 'appointments', element: withSuspense(<AppointmentsPage />) },
      { path: 'goals', element: withSuspense(<GoalsPage />) },
      { path: 'notifications', element: withSuspense(<NotificationsPage />) },
      { path: 'profile', element: withSuspense(<ProfilePage />) },
      { path: 'settings', element: withSuspense(<SettingsPage />) },
    ],
  },
  { path: '/camera-pair/:token', element: withSuspense(<MobileCameraPairPage />) },
  { path: '/legal/terms', element: withSuspense(<LegalPage />) },
  { path: '/legal/privacy', element: withSuspense(<LegalPage />) },
  { path: '/legal/ai-limitations', element: withSuspense(<LegalPage />) },
  { path: '*', element: <NotFoundPage /> },
])
