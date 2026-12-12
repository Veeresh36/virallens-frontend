import { useRef, useState, type DragEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  CheckCircle2,
  FileText,
  History,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { documentsApi } from '../api/client'
import type { DocumentItem, DocumentVersion, ToastType } from '../types'

interface Props {
  documents: DocumentItem[]
  loading: boolean
  onRefresh: () => Promise<void>
  onToast: (type: ToastType, msg: string) => void
}

export function DocumentLibrary({ documents, loading, onRefresh, onToast }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const versionInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null)
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [versionDoc, setVersionDoc] = useState<DocumentItem | null>(null)
  const [versions, setVersions] = useState<DocumentVersion[]>([])
  const [loadingVersions, setLoadingVersions] = useState(false)

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList)
    if (files.length === 0) return

    const validFiles: File[] = []
    for (const file of files) {
      const ext = file.name.split('.').pop()?.toLowerCase()
      if (!ext || !['pdf', 'md', 'txt'].includes(ext)) {
        onToast('error', `Skipped "${file.name}": only .pdf, .md, and .txt are supported.`)
        continue
      }
      if (file.size > 20 * 1024 * 1024) {
        onToast('error', `Skipped "${file.name}": exceeds the 20 MB limit.`)
        continue
      }
      validFiles.push(file)
    }

    if (validFiles.length === 0) return

    setUploading(true)
    let successCount = 0
    try {
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i]
        setUploadProgress(validFiles.length > 1 ? `(${i + 1}/${validFiles.length})` : '')
        try {
          await documentsApi.upload(file)
          successCount++
        } catch (err) {
          onToast('error', `"${file.name}": ${err instanceof Error ? err.message : 'Upload failed.'}`)
        }
      }
      if (successCount > 0) {
        onToast(
          'success',
          successCount === 1
            ? `"${validFiles[0].name}" uploaded and indexed.`
            : `${successCount} documents uploaded and indexed.`
        )
        await onRefresh()
      }
    } finally {
      setUploading(false)
      setUploadProgress('')
    }
  }

  const handleDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragActive(false)
    if (e.dataTransfer.files?.length) {
      void handleUploadFiles(e.dataTransfer.files)
    }
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === documents.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(documents.map((d) => d.id)))
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await documentsApi.delete(deleteTarget.id)
      onToast('success', `"${deleteTarget.title}" and all derived data permanently deleted.`)
      setSelectedIds((prev) => {
        const next = new Set(prev)
        next.delete(deleteTarget.id)
        return next
      })
      setDeleteTarget(null)
      await onRefresh()
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.')
    } finally {
      setDeleting(false)
    }
  }

  const confirmBulkDelete = async () => {
    if (selectedIds.size === 0) return
    setDeleting(true)
    const ids = Array.from(selectedIds)
    let deletedCount = 0
    try {
      for (const id of ids) {
        try {
          await documentsApi.delete(id)
          deletedCount++
        } catch {
          // Continue deleting remaining selected items
        }
      }
      if (deletedCount > 0) {
        onToast('success', `${deletedCount} document(s) permanently deleted.`)
      }
      setSelectedIds(new Set())
      setBulkDeleteOpen(false)
      await onRefresh()
    } finally {
      setDeleting(false)
    }
  }

  const openVersions = async (doc: DocumentItem) => {
    setVersionDoc(doc)
    setLoadingVersions(true)
    try {
      const res = await documentsApi.listVersions(doc.id)
      setVersions(res.versions)
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load versions.')
    } finally {
      setLoadingVersions(false)
    }
  }

  const handleUploadNewVersion = async (file: File) => {
    if (!versionDoc) return
    setUploading(true)
    try {
      await documentsApi.uploadVersion(versionDoc.id, file)
      onToast('success', `New version uploaded and activated for "${versionDoc.title}".`)
      const res = await documentsApi.listVersions(versionDoc.id)
      setVersions(res.versions)
      await onRefresh()
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Version upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const handleActivateVersion = async (versionId: string) => {
    if (!versionDoc) return
    try {
      await documentsApi.activateVersion(versionDoc.id, versionId)
      onToast('success', 'Active document version updated.')
      await onRefresh()
      const res = await documentsApi.listVersions(versionDoc.id)
      setVersions(res.versions)
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to switch version.')
    }
  }

  return (
    <section className="flex flex-col h-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Document Library</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            PDF (with tables), Markdown, or TXT &bull; Max 20 MB
          </p>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3 py-1.5 text-xs font-medium text-white transition-colors"
        >
          <UploadCloud className="h-3.5 w-3.5" />
          {uploading ? `Indexing ${uploadProgress}`.trim() : 'Upload'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.md,.txt"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void handleUploadFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragActive(true)
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`mb-4 cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
          dragActive
            ? 'border-[#6366F1] bg-indigo-500/10'
            : 'border-[var(--border-subtle)] hover:border-indigo-400/50 bg-[var(--bg-obsidian)]/40'
        }`}
      >
        <p className="text-xs text-[var(--text-secondary)]">
          Drag &amp; drop one or more files here, or <span className="text-indigo-400 font-medium">browse</span>
        </p>
      </div>

      {/* Multi-select Toolbar */}
      {documents.length > 0 && (
        <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
          {!selectMode ? (
            <button
              type="button"
              onClick={() => setSelectMode(true)}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <span className="h-4 w-4 rounded border border-[var(--border-subtle)] bg-[var(--bg-obsidian)] flex items-center justify-center" />
              <span>Select</span>
            </button>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <span
                    className={`h-4 w-4 rounded border flex items-center justify-center transition-colors ${
                      selectedIds.size === documents.length
                        ? 'bg-[#6366F1] border-[#6366F1] text-white'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-obsidian)]'
                    }`}
                  >
                    {selectedIds.size === documents.length && <Check className="h-3 w-3" />}
                  </span>
                  <span>{selectedIds.size > 0 ? `${selectedIds.size} selected` : 'Select all'}</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setBulkDeleteOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-medium text-white transition-colors"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete ({selectedIds.size})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectMode(false)
                    setSelectedIds(new Set())
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* List */}
      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-16 rounded-xl bg-[var(--bg-surface-elevated)] animate-pulse"
            />
          ))
        ) : documents.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/40 p-6 text-center">
            <FileText className="h-7 w-7 mx-auto mb-2 text-[var(--text-secondary)] opacity-60" />
            <p className="text-sm font-medium text-[var(--text-primary)]">No documents yet</p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Upload your first PDF, Markdown, or text file to start chatting.
            </p>
          </div>
        ) : (
          documents.map((doc) => (
            <div
              key={doc.id}
              className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/50 hover:bg-[var(--bg-surface-elevated)]/70 p-3 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                {selectMode && (
                  <button
                    type="button"
                    onClick={() => toggleSelect(doc.id)}
                    aria-label={`Select ${doc.title}`}
                    className={`mt-1 h-4 w-4 shrink-0 rounded border flex items-center justify-center transition-colors ${
                      selectedIds.has(doc.id)
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-obsidian)] hover:border-emerald-400'
                    }`}
                  >
                    {selectedIds.has(doc.id) && <Check className="h-3 w-3" />}
                  </button>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[var(--text-primary)] truncate" title={doc.title}>
                    {doc.title}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-[var(--text-secondary)]">
                    <span className="rounded-md bg-emerald-500/15 text-emerald-400 px-1.5 py-0.5 font-medium">
                      v{doc.active_version?.version_number ?? 1}
                    </span>
                    <span>{doc.active_version?.chunk_count ?? 0} chunks</span>
                    <span>&bull;</span>
                    <span className="capitalize">{doc.active_version?.status ?? 'ready'}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void openVersions(doc)}
                    title="Manage versions"
                    className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-indigo-400 hover:bg-indigo-500/10 transition-colors"
                  >
                    <History className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(doc)}
                    title="Permanently delete"
                    className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">Permanently Delete Document?</h3>
              <p className="mt-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                This will permanently remove{' '}
                <strong className="text-[var(--text-primary)] break-all">{deleteTarget.title}</strong>,
                all its versions, chunks, embeddings, and chat citations. This action cannot be undone.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  disabled={deleting}
                  className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void confirmDelete()}
                  disabled={deleting}
                  className="rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-xs font-medium text-white"
                >
                  {deleting ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Bulk Delete Confirmation Modal */}
      {bulkDeleteOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Delete {selectedIds.size} Document(s)?
              </h3>
              <p className="mt-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                This will permanently remove all {selectedIds.size} selected documents, their versions, chunks,
                embeddings, and chat citations. This action cannot be undone.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkDeleteOpen(false)}
                  disabled={deleting}
                  className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void confirmBulkDelete()}
                  disabled={deleting}
                  className="rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-xs font-medium text-white"
                >
                  {deleting ? 'Deleting...' : `Delete ${selectedIds.size}`}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Version History Modal */}
      {versionDoc &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">Version History</h3>
                <p className="text-xs text-[var(--text-secondary)] truncate max-w-[260px]">{versionDoc.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setVersionDoc(null)}
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => versionInputRef.current?.click()}
              disabled={uploading}
              className="w-full mb-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#6366F1] hover:bg-indigo-500 py-2 text-xs font-medium text-white"
            >
              <UploadCloud className="h-4 w-4" />
              {uploading ? 'Uploading & Indexing...' : 'Upload Newer Version'}
            </button>
            <input
              ref={versionInputRef}
              type="file"
              accept=".pdf,.md,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void handleUploadNewVersion(f)
                e.target.value = ''
              }}
            />

            <div className="space-y-2 max-h-64 overflow-y-auto overflow-x-hidden">
              {loadingVersions ? (
                <div className="h-14 rounded-xl bg-[var(--bg-surface-elevated)] animate-pulse" />
              ) : (
                versions.map((v) => {
                  const isActive = versionDoc.active_version?.id === v.id
                  return (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/50 p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p
                          className="text-xs font-medium text-[var(--text-primary)] truncate"
                          title={`v${v.version_number} • ${v.file_name}`}
                        >
                          v{v.version_number} &bull; {v.file_name}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {v.chunk_count} chunks &bull; {v.status}
                        </p>
                      </div>
                      {isActive ? (
                        <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleActivateVersion(v.id)}
                          className="shrink-0 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]"
                        >
                          Activate
                        </button>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>,
          document.body
        )}
    </section>
  )
}
