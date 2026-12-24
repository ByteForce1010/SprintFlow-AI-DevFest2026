import React, { Suspense, lazy, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, getDestinationForUser, useAuth } from './context/AuthContext'
import SplashLoader from './components/SplashLoader'

const AuthPage = lazy(() => import('./pages/auth/AuthPage'))
const SelectAccountType = lazy(() => import('./pages/auth/SelectAccountType'))
const OrgRegistration = lazy(() => import('./pages/auth/OrgRegistration'))
const SelectOrgRole = lazy(() => import('./pages/auth/SelectOrgRole'))
const PmDashboard = lazy(() => import('./pages/PmDashboard'))
const DeveloperDashboard = lazy(() => import('./pages/DeveloperDashboard'))
const ClientDashboard = lazy(() => import('./pages/ClientDashboard'))

function FullscreenLoader() {
  return <SplashLoader indeterminate />
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullscreenLoader />
  if (user) return <Navigate to={getDestinationForUser(user)} replace />
  return children
}

const STEP_ORDER = { SELECT_TYPE: 0, ORG_DETAILS: 1, SELECT_ROLE: 2 }

function OnboardingGuard({ expectedStep, children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullscreenLoader />
  if (!user) return <Navigate to="/auth" replace />
  const expectedDestination = getDestinationForUser(user)
  if (user.onboarding_step === 'COMPLETED' || !(expectedStep in STEP_ORDER)) {
    return <Navigate to={expectedDestination} replace />
  }
  const currentRank = STEP_ORDER[user.onboarding_step] ?? 0
  const targetRank = STEP_ORDER[expectedStep]
  if (targetRank > currentRank) {
    return <Navigate to={expectedDestination} replace />
  }
  return children
}

function RoleGuard({ role, children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullscreenLoader />
  if (!user) return <Navigate to="/auth" replace />
  if (user.onboarding_step !== 'COMPLETED' || user.role !== role) {
    return <Navigate to={getDestinationForUser(user)} replace />
  }
  return children
}

function RootRedirect() {
  const { user, loading } = useAuth()
  if (loading) return <FullscreenLoader />
  return <Navigate to={getDestinationForUser(user)} replace />
}

function AppShell() {
  const { loading } = useAuth()
  const [splashDone, setSplashDone] = useState(false)

  return (
    <>
      {!splashDone && <SplashLoader waitForReady={loading} onDone={() => setSplashDone(true)} />}
      <BrowserRouter>
        <Suspense fallback={<FullscreenLoader />}>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route
              path="/auth"
              element={
                <GuestOnly>
                  <AuthPage />
                </GuestOnly>
              }
            />
            <Route
              path="/onboarding/account-type"
              element={
                <OnboardingGuard expectedStep="SELECT_TYPE">
                  <SelectAccountType />
                </OnboardingGuard>
              }
            />
            <Route
              path="/onboarding/organization"
              element={
                <OnboardingGuard expectedStep="ORG_DETAILS">
                  <OrgRegistration />
                </OnboardingGuard>
              }
            />
            <Route
              path="/onboarding/role"
              element={
                <OnboardingGuard expectedStep="SELECT_ROLE">
                  <SelectOrgRole />
                </OnboardingGuard>
              }
            />
            <Route
              path="/pm"
              element={
                <RoleGuard role="PROJECT_MANAGER">
                  <PmDashboard />
                </RoleGuard>
              }
            />
            <Route
              path="/developer"
              element={
                <RoleGuard role="DEVELOPER">
                  <DeveloperDashboard />
                </RoleGuard>
              }
            />
            <Route
              path="/client"
              element={
                <RoleGuard role="CLIENT">
                  <ClientDashboard />
                </RoleGuard>
              }
            />
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  )
}
