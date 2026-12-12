export interface User {
  id: string
  email: string
  name: string
  avatar_url: string
}

export interface DocumentVersion {
  id: string
  version_number: number
  file_name: string
  mime_type: string
  file_size: number
  status: 'processing' | 'ready' | 'failed'
  error_message: string
  chunk_count: number
  created_at: string
}

export interface DocumentItem {
  id: string
  title: string
  active_version: DocumentVersion | null
  version_count: number
  created_at: string
  updated_at: string
}

export interface Citation {
  index: number
  chunk_id: string
  document_id: string
  document_title: string
  version_number: number
  page_number: number | null
  content_type: 'text' | 'table'
  snippet: string
  score: number
}

export interface CitationDetail {
  chunk_id: string
  document_id: string
  document_title: string
  version_number: number
  page_number: number | null
  content_type: 'text' | 'table'
  content: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations: Citation[]
  created_at: string
}

export interface ChatSession {
  id: string
  title: string
  created_at: string
  updated_at: string
  messages?: ChatMessage[]
}

export type ToastType = 'success' | 'error' | 'warning' | 'info'

export interface ToastItem {
  id: string
  type: ToastType
  message: string
}
