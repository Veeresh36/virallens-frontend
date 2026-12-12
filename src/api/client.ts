import type {
  ChatMessage,
  ChatSession,
  CitationDetail,
  DocumentItem,
  DocumentVersion,
  User,
} from '../types'

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
let memoryCsrfToken: string | null = null

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`))
  return match ? decodeURIComponent(match[2]) : null
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers || {})

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = memoryCsrfToken || getCookie('csrftoken')
    if (csrf) {
      headers.set('X-CSRFToken', csrf)
    }
  }

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
    credentials: 'include',
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || data.detail || `Request failed (${res.status})`)
  }
  return data as T
}

export const authApi = {
  ensureCsrf: async () => {
    const res = await request<{ detail: string; csrfToken?: string }>('/api/auth/csrf/')
    if (res.csrfToken) {
      memoryCsrfToken = res.csrfToken
    }
    return res
  },
  me: () => request<{ user: User }>('/api/auth/me/'),
  register: (payload: { email: string; password: string; name: string }) =>
    request<{ user: User }>('/api/auth/register/', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ user: User }>('/api/auth/login/', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ detail: string }>('/api/auth/logout/', { method: 'POST' }),
}

export const documentsApi = {
  list: () => request<{ documents: DocumentItem[] }>('/api/documents/'),
  upload: (file: File, title?: string) => {
    const form = new FormData()
    form.append('file', file)
    if (title) form.append('title', title)
    return request<{ document: DocumentItem }>('/api/documents/', {
      method: 'POST',
      body: form,
    })
  },
  delete: (docId: string) =>
    request<{ detail: string }>(`/api/documents/${docId}/`, { method: 'DELETE' }),
  listVersions: (docId: string) =>
    request<{ versions: DocumentVersion[] }>(`/api/documents/${docId}/versions/`),
  uploadVersion: (docId: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<{ version: DocumentVersion }>(`/api/documents/${docId}/versions/`, {
      method: 'POST',
      body: form,
    })
  },
  activateVersion: (docId: string, versionId: string) =>
    request<{ document: DocumentItem }>(`/api/documents/${docId}/versions/${versionId}/activate/`, {
      method: 'POST',
    }),
}

export const chatApi = {
  listSessions: () => request<{ sessions: ChatSession[] }>('/api/chats/'),
  getSession: (sessionId: string) =>
    request<{ session: ChatSession }>(`/api/chats/${sessionId}/`),
  deleteSession: (sessionId: string) =>
    request<{ detail: string }>(`/api/chats/${sessionId}/`, { method: 'DELETE' }),
  sendMessage: (message: string, sessionId?: string, truncateFromMessageId?: string) =>
    request<{
      session: ChatSession
      user_message: ChatMessage
      assistant_message: ChatMessage
    }>('/api/chats/', {
      method: 'POST',
      body: JSON.stringify({
        message,
        session_id: sessionId,
        truncate_from_message_id: truncateFromMessageId,
      }),
    }),
  getCitation: (chunkId: string) =>
    request<{ citation: CitationDetail }>(`/api/citations/${chunkId}/`),
}
