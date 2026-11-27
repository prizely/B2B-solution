import {useLayoutEffect, useRef, type ReactNode} from 'react'
import './page-changes-bar.css'

type Props = {
  zh: boolean
  status: string
  error?: boolean
  canSave?: boolean
  canUndo: boolean
  saveButton?: ReactNode
  onSave?: () => void
  onUndo: () => void
}

export function PageChangesBar({zh, status, error, canSave, canUndo, saveButton, onSave, onUndo}: Props) {
  const bar = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const element = bar.current
    return () => {
      if (!element || !element.contains(document.activeElement)) return
      const header = element.closest('.doc-controls')
      requestAnimationFrame(() => {
        if (!header?.isConnected || element.isConnected || document.activeElement !== document.body) return
        const previous = previousFocus.current
        const fallback = () => Array.from(header.querySelectorAll<HTMLElement>('button:enabled, a[href]'))
          .find(control => control.getClientRects().length)
        const target = previous?.isConnected && previous.getClientRects().length ? previous : fallback()
        target?.focus({preventScroll: true})
      })
    }
  }, [])
  return <div ref={bar} className="page-changes-bar" role="group" aria-label={zh ? '變更選項' : 'Change actions'}
    onFocusCapture={event => {
      const previous = event.relatedTarget
      if (previous instanceof HTMLElement && previous !== document.body && !event.currentTarget.contains(previous)) {
        previousFocus.current = previous
      }
    }}
    data-error={error || undefined}>
    <span className="page-changes-bar__status" role="status" aria-atomic="true">{status}</span>
    <div className="page-changes-bar__actions">
      <button type="button" onClick={onUndo} disabled={!canUndo}>{zh ? '復原' : 'Undo'}</button>
      {saveButton ? <div className="page-changes-bar__native-save">{saveButton}</div>
        : <button type="button" className="page-changes-bar__save" onClick={onSave} disabled={!canSave}>
          {zh ? '儲存草稿' : 'Save draft'}
        </button>}
    </div>
  </div>
}
