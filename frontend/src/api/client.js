export const API_BASE = (import.meta.env.VITE_API_BASE || 'http://127.0.0.1:8001').replace(/\/$/, '')

const TOKEN_KEY = 'sprintflow_access_token'
const USER_KEY = 'sprintflow_user'

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function setSession(token, user) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

export async function apiRequest(path, { method = 'GET', body, isFormData = false, token } = {}) {
  const authToken = token !== undefined ? token : getStoredToken()
  const headers = {}
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`
  }
  let payload = body
  if (body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: payload,
    })
  } catch {
    throw new ApiError(
      `Cannot reach SprintFlow API at ${API_BASE}. Make sure the FastAPI server is running.`,
      0
    )
  }

  const contentType = res.headers.get('content-type') || ''
  let data = null
  if (contentType.includes('application/json')) {
    data = await res.json().catch(() => null)
  } else {
    data = await res.text().catch(() => null)
  }

  if (!res.ok) {
    if (res.status === 401 && authToken && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sprintflow:unauthorized'))
    }
    const detail =
      (data && typeof data === 'object' && (data.detail || data.message)) ||
      (typeof data === 'string' && data) ||
      `Request failed (${res.status})`
    const message = Array.isArray(detail)
      ? detail.map((d) => d.msg || JSON.stringify(d)).join('; ')
      : String(detail)
    throw new ApiError(message, res.status, data)
  }

  return data
}

export async function fetchAuthorizedBlobUrl(path) {
  const token = getStoredToken()
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) throw new ApiError('Could not load audio file', res.status)
  const blob = await res.blob()
  return URL.createObjectURL(blob)
}
