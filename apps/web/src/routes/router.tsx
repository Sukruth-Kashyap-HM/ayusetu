import * as React from 'react'
import { createBrowserRouter, Link, Navigate } from 'react-router'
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
const HealthBridgePage = React.lazy(() => import('@/features/healthbridge/HealthBridgePage').then((m) => ({ default: m.HealthBridgePage })))
const AssistantPage = React.lazy(() => import('@/features/assistant/AssistantPage').then((m) => ({ default: m.AssistantPage })))
const SchemeBridgePage = React.lazy(() => import('@/features/schemebridge/SchemeBridgePage').then((m) => ({ default: m.SchemeBridgePage })))
const SpecialistsPage = React.lazy(() => import('@/features/clinician/SpecialistsPage').then((m) => ({ default: m.SpecialistsPage })))
const GrievancePage = React.lazy(() => import('@/features/grievances/GrievancePage').then((m) => ({ default: m.GrievancePage })))
const AyuCardPage = React.lazy(() => import('@/features/passport/AyuCardPage').then((m) => ({ default: m.AyuCardPage })))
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
      <p className="eyebrow">404 · Page not found</p>
      <h1 className="font-display text-3xl font-semibold">Page not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">The requested AYUSETHU page does not exist.</p>
      <div className="flex gap-3">
        <Button variant="outline" asChild>
          <Link to="/">Home</Link>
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
  { path: '/sso-callback', element: withSuspense(<AuthPage />) },
  { path: '/auth/sso-callback', element: withSuspense(<AuthPage />) },
  { path: '/login', element: <Navigate to="/auth/login" replace /> },
  { path: '/signup', element: <Navigate to="/auth/signup" replace /> },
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
      { path: 'healthbridge', element: withSuspense(<HealthBridgePage />) },
      { path: 'passport', element: withSuspense(<AyuCardPage />) },
      { path: 'schemebridge', element: withSuspense(<SchemeBridgePage />) },
      { path: 'specialists', element: withSuspense(<SpecialistsPage />) },
      { path: 'grievances', element: withSuspense(<GrievancePage />) },
      { path: 'privacy', element: withSuspense(<PrivacySecurityPage />) },
      { path: 'appointments', element: withSuspense(<AppointmentsPage />) },
      { path: 'goals', element: withSuspense(<GoalsPage />) },
      { path: 'notifications', element: withSuspense(<NotificationsPage />) },
      { path: 'profile', element: withSuspense(<ProfilePage />) },
      { path: 'settings', element: withSuspense(<SettingsPage />) },
      // Simplified redirect routes for retired modules
      { path: 'carelink', element: <Navigate to="/app" replace /> },
      { path: 'communitycare', element: <Navigate to="/app/appointments" replace /> },
      { path: 'clinician', element: <Navigate to="/app" replace /> },
      { path: 'facility', element: <Navigate to="/app" replace /> },
    ],
  },
  { path: '/camera-pair/:token', element: withSuspense(<MobileCameraPairPage />) },
  { path: '/legal/terms', element: withSuspense(<LegalPage />) },
  { path: '/legal/privacy', element: withSuspense(<LegalPage />) },
  { path: '/legal/ai-limitations', element: withSuspense(<LegalPage />) },
  { path: '*', element: <NotFoundPage /> },
])
