import { useCallback, useEffect, useState } from 'react'
import {
  LogOut,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { authApi, chatApi, documentsApi } from './api/client'
import { AuthView } from './components/AuthView'
import { ChatWorkspace } from './components/ChatWorkspace'
import { DocumentLibrary } from './components/DocumentLibrary'
import { ToastContainer } from './components/ToastContainer'
import type { ChatMessage, ChatSession, DocumentItem, ToastItem, ToastType, User } from './types'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authChecking, setAuthChecking] = useState(true)
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [docsLoading, setDocsLoading] = useState(false)
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | undefined>(undefined)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [dark, setDark] = useState(() => localStorage.getItem('virallens_theme') !== 'light')
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const addToast = useCallback((type: ToastType, message: string) => {
    const id = crypto.randomUUID()
    setToasts((prev) => [...prev, { id, type, message }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4500)
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('virallens_theme', dark ? 'dark' : 'light')
  }, [dark])

  const loadDocuments = useCallback(async () => {
    setDocsLoading(true)
    try {
      const res = await documentsApi.list()
      setDocuments(res.documents)
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to load documents.')
    } finally {
      setDocsLoading(false)
    }
  }, [addToast])

  const loadSessions = useCallback(async () => {
    try {
      const res = await chatApi.listSessions()
      setSessions(res.sessions)
    } catch {
      // Ignore silent session list errors
    }
  }, [])

  useEffect(() => {
    const init = async () => {
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), 4000)
      )
      try {
        await Promise.race([
          (async () => {
            await authApi.ensureCsrf()
            const res = await authApi.me()
            setUser(res.user)
          })(),
          timeout,
        ])
      } catch {
        setUser(null)
      } finally {
        setAuthChecking(false)
      }
    }
    void init()
  }, [])

  useEffect(() => {
    if (user) {
      void loadDocuments()
      void loadSessions()
    }
  }, [user, loadDocuments, loadSessions])

  const handleSelectSession = async (id: string) => {
    try {
      const res = await chatApi.getSession(id)
      setActiveSessionId(id)
      setMessages(res.session.messages || [])
      setSidebarOpen(false)
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to load chat.')
    }
  }

  const handleDeleteSession = async (id: string) => {
    try {
      await chatApi.deleteSession(id)
      if (activeSessionId === id) {
        setActiveSessionId(undefined)
        setMessages([])
      }
      await loadSessions()
    } catch {
      addToast('error', 'Failed to delete chat.')
    }
  }

  const handleNewChat = () => {
    setActiveSessionId(undefined)
    setMessages([])
    setSidebarOpen(false)
  }

  const handleLogout = async () => {
    try {
      await authApi.logout()
      setUser(null)
      setDocuments([])
      setSessions([])
      setMessages([])
      addToast('info', 'Signed out.')
    } catch {
      addToast('error', 'Failed to sign out.')
    }
  }

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-obsidian)]">
        <div className="h-8 w-8 rounded-full border-2 border-[#6366F1] border-t-transparent animate-spin" />
      </div>
    )
  }

  if (!user) {
    return (
      <>
        <AuthView onSuccess={setUser} onToast={addToast} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  return (
    <div className="h-screen overflow-hidden flex bg-[var(--bg-obsidian)] text-[var(--text-primary)]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
        />
      )}

      {/* ChatGPT-style Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-80 bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex-1 inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/60 hover:bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs font-medium transition-colors"
          >
            <MessageSquarePlus className="h-4 w-4 text-indigo-400" />
            <span>New Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Chat History */}
        {sessions.length > 0 && (
          <div className="px-3 pt-3 pb-2 border-b border-[var(--border-subtle)] max-h-44 overflow-y-auto">
            <p className="px-1 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Recent Chats
            </p>
            <div className="space-y-1">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                    activeSessionId === s.id
                      ? 'bg-indigo-500/15 text-[#A5B4FC]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-elevated)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void handleSelectSession(s.id)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    title={s.title}
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{s.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSession(s.id)}
                    aria-label="Delete chat"
                    className="opacity-0 group-hover:opacity-100 p-1 hover:text-rose-400 transition-opacity"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Document Library inside Sidebar */}
        <div className="flex-1 min-h-0 overflow-hidden p-2">
          <DocumentLibrary
            documents={documents}
            loading={docsLoading}
            onRefresh={loadDocuments}
            onToast={addToast}
          />
        </div>

        {/* User Footer */}
        <div className="p-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--text-secondary)] truncate" title={user.email}>
            {user.email}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle theme"
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
            >
              {dark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-indigo-500" />}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Sign Out"
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-elevated)] transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Chat Area */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-obsidian)] px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="p-1.5 rounded-lg border border-[var(--border-subtle)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              <span className="font-semibold text-sm tracking-tight">ViralLens</span>
            </div>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)]">
            {documents.length} active {documents.length === 1 ? 'document' : 'documents'}
          </span>
        </header>

        <div className="flex-1 min-h-0">
          <ChatWorkspace
            hasDocuments={documents.length > 0}
            sessionId={activeSessionId}
            messages={messages}
            onSessionChange={(id, msgs) => {
              setActiveSessionId(id)
              setMessages(msgs)
            }}
            onRefreshSessions={loadSessions}
            onToast={addToast}
          />
        </div>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
