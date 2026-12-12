import React from 'react'
import { Download, ExternalLink, Play } from 'lucide-react'

function extractYouTubeIds(text: string): string[] {
  const regex = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/g
  const ids = new Set<string>()
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    ids.add(match[1])
  }
  return Array.from(ids)
}

function downloadTableCsv(headers: string[], rows: string[][]) {
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((r) => headers.map((_, idx) => escape(r[idx] ?? '')).join(',')),
  ].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `virallens-table-${Date.now()}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\))/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-xs font-mono text-[#A5B4FC]"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/)
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-400 underline underline-offset-2 hover:text-emerald-300"
        >
          {linkMatch[1]}
        </a>
      )
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>
  })
}

function extractYouTubeSearchLinks(text: string): { title: string; url: string }[] {
  const regex = /\[([^\]]+)\]\((https?:\/\/(?:www\.)?youtube\.com\/results\?search_query=[^)]+)\)/g
  const items: { title: string; url: string }[] = []
  const seen = new Set<string>()
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    if (!seen.has(match[2])) {
      seen.add(match[2])
      items.push({ title: match[1], url: match[2] })
    }
  }
  return items
}

export function MarkdownContent({ content }: { content: string }) {
  const lines = content.split('\n')
  const blocks: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    // Detect Markdown table
    if (
      line.trim().startsWith('|') &&
      i + 1 < lines.length &&
      lines[i + 1].trim().startsWith('|') &&
      lines[i + 1].includes('---')
    ) {
      const headerCells = line
        .trim()
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())
      i += 2 // skip header + separator
      const bodyRows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const rowCells = lines[i]
          .trim()
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim())
        bodyRows.push(rowCells)
        i++
      }

      blocks.push(
        <div key={`tbl-${i}`} className="my-3 space-y-1.5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => downloadTableCsv(headerCells, bodyRows)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/60 hover:bg-[var(--bg-surface-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Download className="h-3 w-3" />
              Download CSV
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
            <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]">
              <tr>
                {headerCells.map((h, idx) => (
                  <th
                    key={idx}
                    className="px-3 py-2 font-semibold border-b border-[var(--border-subtle)]"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-[var(--bg-obsidian)]/40">
                  {headerCells.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-[var(--text-primary)]">
                      {renderInline(row[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )
      continue
    }

    // Bullet list item
    if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
      const listItems: string[] = []
      while (
        i < lines.length &&
        (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))
      ) {
        listItems.push(lines[i].trim().slice(2))
        i++
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2 list-disc pl-5 space-y-1">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      )
      continue
    }

    // Empty line
    if (!line.trim()) {
      i++
      continue
    }

    // Regular paragraph
    blocks.push(
      <p key={`p-${i}`} className="my-1.5 leading-relaxed">
        {renderInline(line)}
      </p>
    )
    i++
  }

  const youtubeIds = extractYouTubeIds(content)
  const youtubeSearches = extractYouTubeSearchLinks(content)

  return (
    <div className="space-y-2">
      <div className="space-y-1">{blocks}</div>

      {(youtubeIds.length > 0 || youtubeSearches.length > 0) && (
        <div className="pt-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
            Related Videos ({youtubeIds.length || youtubeSearches.length})
          </p>
          <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
            {youtubeIds.map((vid) => (
              <a
                key={vid}
                href={`https://www.youtube.com/watch?v=${vid}`}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative w-56 shrink-0 snap-start overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/60 hover:border-emerald-500/50 transition-all duration-200"
              >
                <div className="relative aspect-video w-full overflow-hidden">
                  <img
                    src={`https://img.youtube.com/vi/${vid}/hqdefault.jpg`}
                    alt="YouTube video thumbnail"
                    loading="lazy"
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center group-hover:bg-black/20 transition-colors">
                    <div className="h-10 w-10 rounded-full bg-emerald-600/90 text-white flex items-center justify-center shadow-lg">
                      <Play className="h-4 w-4 fill-current ml-0.5" />
                    </div>
                  </div>
                </div>
                <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] group-hover:text-emerald-400">
                  <span className="truncate">Watch on YouTube</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </div>
              </a>
            ))}

            {youtubeIds.length === 0 &&
              youtubeSearches.map((item) => (
                <a
                  key={item.url}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative w-56 shrink-0 snap-start overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-obsidian)]/60 hover:border-emerald-500/50 transition-all duration-200 flex flex-col justify-between"
                >
                  <div className="aspect-video w-full bg-gradient-to-br from-emerald-950/80 via-[#0b1114] to-emerald-900/40 flex flex-col items-center justify-center p-3 text-center">
                    <div className="h-10 w-10 rounded-full bg-emerald-600/90 text-white flex items-center justify-center shadow-lg mb-2 group-hover:scale-110 transition-transform">
                      <Play className="h-4 w-4 fill-current ml-0.5" />
                    </div>
                    <p className="text-[11px] font-medium text-[var(--text-primary)] line-clamp-2">
                      {item.title}
                    </p>
                  </div>
                  <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] group-hover:text-emerald-400 border-t border-[var(--border-subtle)]">
                    <span className="truncate">Open on YouTube</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </div>
                </a>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}
