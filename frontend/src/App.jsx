import React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, getDestinationForUser, useAuth } from './context/AuthContext'
import AuthPage from './pages/auth/AuthPage'
import SelectAccountType from './pages/auth/SelectAccountType'
import OrgRegistration from './pages/auth/OrgRegistration'
import SelectOrgRole from './pages/auth/SelectOrgRole'
import PmDashboard from './pages/PmDashboard'
import DeveloperDashboard from './pages/DeveloperDashboard'
import ClientDashboard from './pages/ClientDashboard'

function FullscreenLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center text-sm text-slate-300">
      Loading SprintFlow AI...
    </div>
  )
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullscreenLoader />
  if (user) return <Navigate to={getDestinationForUser(user)} replace />
  return children
}

function OnboardingGuard({ expectedStep, children }) {
  const { user, loading } = useAuth()
  if (loading) return <FullscreenLoader />
  if (!user) return <Navigate to="/auth" replace />
  const expectedDestination = getDestinationForUser(user)
  const stepToRoute = {
    SELECT_TYPE: '/onboarding/account-type',
    ORG_DETAILS: '/onboarding/organization',
    SELECT_ROLE: '/onboarding/role',
  }
  if (user.onboarding_step !== expectedStep) {
    return <Navigate to={expectedDestination} replace />
  }
  if (!stepToRoute[expectedStep]) {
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

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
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
      </BrowserRouter>
    </AuthProvider>
  )
}
