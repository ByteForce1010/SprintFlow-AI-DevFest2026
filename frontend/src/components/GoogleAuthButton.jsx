import React, { useEffect, useRef, useState } from 'react'
import { apiRequest } from '../api/client'

const GIS_SRC = 'https://accounts.google.com/gsi/client?hl=en'
let gsiScriptPromise = null

function loadGoogleGsiScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'))
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  if (gsiScriptPromise) return gsiScriptPromise

  gsiScriptPromise = new Promise((resolve, reject) => {
    const finishIfReady = () => {
      if (window.google?.accounts?.oauth2) {
        resolve()
        return true
      }
      return false
    }

    const existing = document.querySelector('script[src^="https://accounts.google.com/gsi/client"]')
    if (existing) {
      let elapsed = 0
      const poll = window.setInterval(() => {
        if (finishIfReady()) {
          window.clearInterval(poll)
          return
        }
        elapsed += 100
        if (elapsed >= 5000) {
          window.clearInterval(poll)
          gsiScriptPromise = null
          reject(new Error('Google Sign-In script did not become ready in time.'))
        }
      }, 100)
      existing.addEventListener(
        'load',
        () => {
          window.clearInterval(poll)
          if (!finishIfReady()) {
            gsiScriptPromise = null
            reject(new Error('Google Sign-In initialized without oauth2 support.'))
          }
        },
        { once: true }
      )
      existing.addEventListener(
        'error',
        () => {
          window.clearInterval(poll)
          gsiScriptPromise = null
          reject(new Error('Failed to load Google Identity Services script.'))
        },
        { once: true }
      )
      return
    }

    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.defer = true
    script.onload = () => {
      if (!finishIfReady()) {
        gsiScriptPromise = null
        reject(new Error('Google Sign-In initialized without oauth2 support.'))
      }
    }
    script.onerror = () => {
      gsiScriptPromise = null
      reject(new Error('Failed to load Google Identity Services script.'))
    }
    document.head.appendChild(script)
  })
  return gsiScriptPromise
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.58-5.17 3.58-8.84Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.88-3.01c-1.08.72-2.46 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28a7.21 7.21 0 0 1 0-4.56V6.61H1.26a12 12 0 0 0 0 10.78l4.01-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.26 6.61l4.01 3.11C6.22 6.87 8.87 4.76 12 4.76Z"
      />
    </svg>
  )
}

export default function GoogleAuthButton({ mode = 'signin', disabled = false, onSuccess, onError }) {
  const onSuccessRef = useRef(onSuccess)
  const onErrorRef = useRef(onError)

  const [clientId, setClientId] = useState(() => (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    onSuccessRef.current = onSuccess
    onErrorRef.current = onError
  }, [onSuccess, onError])

  useEffect(() => {
    if (clientId) return undefined
    let cancelled = false
    apiRequest('/auth/google/config', { token: null })
      .then((cfg) => {
        if (!cancelled && cfg?.enabled && cfg?.client_id) {
          setClientId(cfg.client_id)
        }
      })
      .catch(() => {
        // Keep button visible with configuration message on click
      })
    return () => {
      cancelled = true
    }
  }, [clientId])

  async function handleClick() {
    if (busy || disabled) return
    if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
      const localhostUrl = window.location.href.replace('://127.0.0.1', '://localhost')
      onErrorRef.current?.(
        'Google Sign-In requires http://localhost:5173 instead of http://127.0.0.1:5173. Redirecting you to localhost...'
      )
      window.setTimeout(() => {
        window.location.assign(localhostUrl)
      }, 600)
      return
    }
    if (!clientId) {
      onErrorRef.current?.(
        'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID in backend/.env (and add http://localhost and http://localhost:5173 to Authorized JavaScript origins in Google Cloud Console), then restart the backend.'
      )
      return
    }

    setBusy(true)
    try {
      await loadGoogleGsiScript()
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: async (tokenResponse) => {
          if (tokenResponse?.error) {
            setBusy(false)
            if (tokenResponse.error !== 'popup_closed_by_user' && tokenResponse.error !== 'access_denied') {
              onErrorRef.current?.(tokenResponse.error_description || 'Google sign-in was cancelled or blocked.')
            }
            return
          }
          if (!tokenResponse?.access_token) {
            setBusy(false)
            onErrorRef.current?.('Google did not return a valid access token. Please try again.')
            return
          }
          try {
            const data = await apiRequest('/auth/google', {
              method: 'POST',
              body: { access_token: tokenResponse.access_token, intent: mode },
              token: null,
            })
            onSuccessRef.current?.(data)
          } catch (err) {
            onErrorRef.current?.(err.message || 'Google authentication failed.', err)
          } finally {
            setBusy(false)
          }
        },
        error_callback: (err) => {
          setBusy(false)
          if (err?.type === 'popup_closed') return
          if (err?.type === 'popup_failed_to_open') {
            onErrorRef.current?.('Pop-up blocked by your browser. Please allow pop-ups for this site and try again.')
            return
          }
          onErrorRef.current?.('Could not complete Google Sign-In. Please check Authorized JavaScript origins in Google Cloud Console.')
        },
      })
      tokenClient.requestAccessToken({ prompt: 'select_account' })
    } catch {
      setBusy(false)
      onErrorRef.current?.(
        'Could not load Google Sign-In (accounts.google.com/gsi/client). Check internet connectivity or ad-blocker settings.'
      )
    }
  }

  const label = busy
    ? 'Connecting to Google...'
    : mode === 'signup'
      ? 'Sign up with Google'
      : 'Continue with Google'

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={handleClick}
      className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 hover:border-indigo-300/40 px-4 py-2.5 text-sm font-semibold text-slate-100 backdrop-blur-md transition disabled:opacity-60"
    >
      <GoogleMark />
      <span>{label}</span>
    </button>
  )
}
