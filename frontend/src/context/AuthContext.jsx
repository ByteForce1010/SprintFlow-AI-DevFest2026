import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { apiRequest, clearSession, getStoredToken, getStoredUser, setSession } from '../api/client'

const AuthContext = createContext(null)

export function getDestinationForUser(user) {
  if (!user) return '/auth'
  if (user.onboarding_step !== 'COMPLETED') {
    if (user.onboarding_step === 'ORG_DETAILS') return '/onboarding/organization'
    if (user.onboarding_step === 'SELECT_ROLE') return '/onboarding/role'
    return '/onboarding/account-type'
  }
  if (user.role === 'PROJECT_MANAGER') return '/pm'
  if (user.role === 'DEVELOPER') return '/developer'
  if (user.role === 'CLIENT') return '/client'
  return '/auth'
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken())
  const [user, setUser] = useState(() => getStoredUser())
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()))

  const applyAuthPayload = useCallback((payload) => {
    setSession(payload.access_token, payload.user)
    setToken(payload.access_token)
    setUser(payload.user)
    return payload.user
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setToken(null)
    setUser(null)
  }, [])

  const refreshMe = useCallback(async () => {
    const current = getStoredToken()
    if (!current) {
      setLoading(false)
      return null
    }
    try {
      const payload = await apiRequest('/auth/me', { token: current })
      return applyAuthPayload(payload)
    } catch {
      logout()
      return null
    } finally {
      setLoading(false)
    }
  }, [applyAuthPayload, logout])

  useEffect(() => {
    refreshMe()
  }, [refreshMe])

  return (
    <AuthContext.Provider value={{ token, user, loading, applyAuthPayload, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
