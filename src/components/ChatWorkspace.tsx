import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BookOpen, Loader2, Pencil, Send, Sparkles, X } from 'lucide-react'
import { chatApi } from '../api/client'
import { MarkdownContent } from './MarkdownContent'
import type { ChatMessage, Citation, CitationDetail, ToastType } from '../types'

interface Props {
  hasDocuments: boolean
  sessionId?: string
  messages: ChatMessage[]
  onSessionChange: (sessionId: string | undefined, messages: ChatMessage[]) => void
  onRefreshSessions: () => Promise<void>
  onToast: (type: ToastType, msg: string) => void
}

export function ChatWorkspace({
  hasDocuments,
  sessionId,
  messages,
  onSessionChange,
  onRefreshSessions,
  onToast,
}: Props) {
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')
  const [activeCitation, setActiveCitation] = useState<CitationDetail | null>(null)
  const [loadingCitation, setLoadingCitation] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const handleSend = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || sending) return

    const tempId = `temp-${Date.now()}`
    const optimisticMsg: ChatMessage = {
      id: tempId,
      role: 'user',
      content: trimmed,
      citations: [],
      created_at: new Date().toISOString(),
    }

    setSending(true)
    setInput('')
    const nextWithOptimistic = [...messages, optimisticMsg]
    onSessionChange(sessionId, nextWithOptimistic)

    try {
      const res = await chatApi.sendMessage(trimmed, sessionId)
      const finalMessages = [
        ...nextWithOptimistic.filter((m) => m.id !== tempId),
        res.user_message,
        res.assistant_message,
      ]
      onSessionChange(res.session.id, finalMessages)
      void onRefreshSessions()
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to get answer.')
      onSessionChange(sessionId, messages)
      setInput(trimmed)
    } finally {
      setSending(false)
    }
  }

  const handleEditResend = async (msgId: string) => {
    const trimmed = editingText.trim()
    if (!trimmed || sending) return

    const idx = messages.findIndex((m) => m.id === msgId)
    const baseMessages = idx >= 0 ? messages.slice(0, idx) : messages
    const tempId = `temp-edit-${Date.now()}`
    const optimisticMsg: ChatMessage = {
      id: tempId,
      role: 'user',
      content: trimmed,
      citations: [],
      created_at: new Date().toISOString(),
    }

    setEditingMsgId(null)
    setEditingText('')
    setSending(true)
    const nextWithOptimistic = [...baseMessages, optimisticMsg]
    onSessionChange(sessionId, nextWithOptimistic)

    try {
      const res = await chatApi.sendMessage(trimmed, sessionId, msgId)
      onSessionChange(res.session.id, [
        ...baseMessages,
        res.user_message,
        res.assistant_message,
      ])
      void onRefreshSessions()
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to re-ask.')
      onSessionChange(sessionId, messages)
    } finally {
      setSending(false)
    }
  }

  const openCitation = async (c: Citation) => {
    setLoadingCitation(true)
    try {
      const res = await chatApi.getCitation(c.chunk_id)
      setActiveCitation(res.citation)
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not load citation.')
    } finally {
      setLoadingCitation(false)
    }
  }

  return (
    <section className="flex flex-col h-full relative overflow-hidden bg-[var(--bg-obsidian)]">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {messages.length === 0 ? (
            <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
              <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-4">
                <BookOpen className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                {hasDocuments ? 'What can I help you find?' : 'Upload a document to begin'}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] max-w-md mt-2 leading-relaxed">
                Ask any question in plain language. Every answer is grounded in your active documents with clickable source citations.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`group flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {m.role === 'assistant' && (
                  <div className="h-7 w-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0 mt-1">
                    <Sparkles className="h-3.5 w-3.5" />
                  </div>
                )}

                {m.role === 'user' && editingMsgId !== m.id && !sending && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMsgId(m.id)
                      setEditingText(m.content)
                    }}
                    title="Edit & re-ask"
                    className="opacity-0 group-hover:opacity-100 self-center p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-all"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  {editingMsgId === m.id ? (
                    <div className="space-y-2 min-w-[240px]">
                      <textarea
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        rows={2}
                        className="w-full rounded-xl bg-black/20 border border-white/20 px-3 py-2 text-sm text-white focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingMsgId(null)}
                          className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs font-medium text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleEditResend(m.id)}
                          disabled={!editingText.trim()}
                          className="rounded-lg bg-white text-[#6366F1] hover:bg-white/90 px-2.5 py-1 text-xs font-semibold"
                        >
                          Save &amp; Re-ask
                        </button>
                      </div>
                    </div>
                  ) : m.role === 'assistant' ? (
                    <MarkdownContent content={m.content} />
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}

                  {m.role === 'assistant' && m.citations && m.citations.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5">
                      {m.citations.map((c) => (
                        <button
                          key={c.chunk_id}
                          type="button"
                          onClick={() => void openCitation(c)}
                          title={`${c.document_title} • v${c.version_number}${c.page_number ? ` • Page ${c.page_number}` : ''}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-medium text-emerald-400 transition-colors"
                        >
                          <span>[{c.index}]</span>
                          <span className="truncate max-w-[140px]">{c.document_title}</span>
                          {c.page_number && <span>p.{c.page_number}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex gap-3 justify-start">
              <div className="h-7 w-7 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0 mt-1">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-secondary)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                <span>Searching documents &amp; generating answer...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* ChatGPT-style Bottom Input Bar */}
      <div className="p-4 bg-gradient-to-t from-[var(--bg-obsidian)] via-[var(--bg-obsidian)] to-transparent">
        <form
          onSubmit={handleSend}
          className="max-w-3xl mx-auto flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 shadow-lg focus-within:ring-2 focus-within:ring-emerald-500"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={hasDocuments ? 'Message ViralLens...' : 'Upload a document in the sidebar first...'}
            maxLength={2000}
            disabled={!hasDocuments || sending}
            className="flex-1 bg-transparent px-2 py-1.5 text-sm text-[var(--text-primary)] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!hasDocuments || sending || !input.trim()}
            aria-label="Send message"
            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 p-2 text-white transition-colors"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Citation Inspector Drawer */}
      {(activeCitation || loadingCitation) && (
        <div className="absolute inset-y-0 right-0 w-full sm:w-96 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-xl p-5 shadow-2xl flex flex-col z-20">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Source Passage</h3>
            <button
              type="button"
              onClick={() => setActiveCitation(null)}
              className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {loadingCitation ? (
            <div className="h-32 rounded-xl bg-[var(--bg-surface-elevated)] animate-pulse" />
          ) : (
            activeCitation && (
              <div className="flex-1 overflow-y-auto space-y-3">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/60 p-3 text-xs space-y-1">
                  <p className="font-semibold text-[var(--text-primary)]">{activeCitation.document_title}</p>
                  <p className="text-[var(--text-secondary)]">
                    Version {activeCitation.version_number}
                    {activeCitation.page_number ? ` • Page ${activeCitation.page_number}` : ''}
                    {` • ${activeCitation.content_type.toUpperCase()}`}
                  </p>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--text-primary)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/40 p-3.5">
                  {activeCitation.content}
                </pre>
              </div>
            )
          )}
        </div>
      )}
    </section>
  )
}
