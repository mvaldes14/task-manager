import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import ReactMarkdown from 'react-markdown'
import { Check, Copy, X } from 'lucide-react'

export function DescriptionModal({ description, editing, onChange, onEditingChange, onClose, onSave }) {
  const [copied, setCopied] = useState(false)

  const copyDescription = async () => {
    try {
      await navigator.clipboard.writeText(description)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  useEffect(() => {
    const handleKeyDown = event => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
      <div className="absolute inset-0 bg-black/50" />
      <section role="dialog" aria-modal="true" aria-labelledby="description-modal-title" className="relative z-10 flex w-full max-w-2xl max-h-[min(80vh,700px)] flex-col overflow-hidden rounded-xl border border-td-border dark:border-tn-border bg-td-bg2 dark:bg-tn-bg2 shadow-e2">
        <header className="flex shrink-0 items-center justify-between border-b border-td-border/50 dark:border-tn-border/50 px-4 py-3">
          <h2 id="description-modal-title" className="text-sm font-semibold text-td-fg dark:text-tn-fg">Description</h2>
          <div className="flex items-center gap-2">
            <button type="button" onClick={copyDescription} aria-label={copied ? 'Description copied' : 'Copy description Markdown'} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-td-blue dark:focus-visible:ring-tn-blue ${copied ? 'text-td-green dark:text-tn-green bg-td-green/10 dark:bg-tn-green/10' : 'text-td-muted dark:text-tn-muted hover:bg-td-surface dark:hover:bg-tn-surface'}`}>
              {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy'}
            </button>
            {editing ? (
              <button type="button" onClick={() => { onSave(); onEditingChange(false) }} className="rounded-md px-2.5 py-1.5 text-xs font-medium text-white bg-td-blue dark:bg-tn-blue hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-td-blue dark:focus-visible:ring-tn-blue">Save</button>
            ) : (
              <button type="button" onClick={() => onEditingChange(true)} className="rounded-md px-2.5 py-1.5 text-xs font-medium text-td-blue dark:text-tn-blue hover:bg-td-blue/10 dark:hover:bg-tn-blue/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-td-blue dark:focus-visible:ring-tn-blue">Edit</button>
            )}
            <button type="button" onClick={onClose} aria-label="Close description" className="rounded-md p-1.5 text-td-muted dark:text-tn-muted hover:bg-td-surface dark:hover:bg-tn-surface hover:text-td-fg dark:hover:text-tn-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-td-blue dark:focus-visible:ring-tn-blue"><X size={18} /></button>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
          {editing ? (
            <textarea autoFocus value={description} onChange={event => onChange(event.target.value)} onBlur={onSave} placeholder="Add details…" className="min-h-64 w-full resize-y bg-transparent text-sm leading-relaxed text-td-fg dark:text-tn-fg outline-none" />
          ) : (
            <div className="break-words text-sm leading-7 text-td-fg dark:text-tn-fg [&_h1]:mb-3 [&_h1]:mt-6 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:leading-tight [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:leading-snug [&_h3]:mb-2 [&_h3]:mt-4 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_li>ul]:my-1 [&_li>ol]:my-1 [&_a]:text-td-blue dark:[&_a]:text-tn-blue [&_a]:underline [&_a]:underline-offset-2 [&_a]:hover:opacity-80 [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-td-border dark:[&_blockquote]:border-tn-border [&_blockquote]:pl-4 [&_blockquote]:text-td-muted dark:[&_blockquote]:text-tn-muted [&_code]:rounded [&_code]:bg-td-surface dark:[&_code]:bg-tn-surface [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.9em] [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-td-border dark:[&_pre]:border-tn-border [&_pre]:bg-td-surface dark:[&_pre]:bg-tn-surface [&_pre]:p-4 [&_pre_code]:block [&_pre_code]:whitespace-pre-wrap [&_pre_code]:break-words [&_pre_code]:bg-transparent [&_pre_code]:p-0">
              {description.trim() ? <ReactMarkdown components={{ a: ({ ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />, pre: ({ children, ...props }) => <pre {...props}>{children}</pre> }}>{description}</ReactMarkdown> : <p className="text-td-muted dark:text-tn-muted">No description</p>}
            </div>
          )}
        </div>
      </section>
    </div>,
    document.body,
  )
}
