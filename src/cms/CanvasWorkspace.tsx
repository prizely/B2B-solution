'use client'

import {useCallback, useEffect, useId, useRef, useState, type ReactNode} from 'react'
import {mediaUrl} from '../content/model'
import {playHeadlineEffect} from '../components/playHeadlineEffect'
import {HeadlinePreviewContext} from './HeadlineAnimationControl'
import type {HeadlineEffect, ReferenceEdit} from '../content/reference/editing'
import type {EditorSlots} from './reference-editor-labels'
import type {CanvasDocument} from './editor-canvas-document'
import './editor-canvas.css'

type Props = {
  canvas: CanvasDocument
  entries: ReferenceEdit[]
  slots: EditorSlots
  zh: boolean
  readOnly: boolean
  pagesPanel: ReactNode
  edit: (key: string, value: string) => void
  controls: (key: string) => ReactNode
}

function fieldChoice(entry: ReferenceEdit, slots: EditorSlots) {
  const slot = slots[entry.key]
  const label = slot?.label ?? entry.label
  if (!slot?.showTextExcerpt) return label
  const text = entry.value.replace(/\s+/g, ' ').trim()
  if (!text || text === label) return label
  const chars = Array.from(text)
  const excerpt = chars.length > 36 ? chars.slice(0, 35).join('') + '…' : text
  return label + ' · ' + excerpt
}

export function CanvasWorkspace({canvas, entries, slots, zh, readOnly, pagesPanel, edit, controls}: Props) {
  // Keep the frame and its caret intact while a background save re-renders the
  // form. The parent keys this workspace by document and content language.
  const [html] = useState(canvas.html)
  const [frame, setFrame] = useState<Document | null>(null)
  const attachFrame = useCallback((iframe: HTMLIFrameElement | null) => {
    if (iframe?.contentDocument?.readyState === 'complete') setFrame(iframe.contentDocument)
  }, [])
  const [tab, setTab] = useState<'edit' | 'pages'>('edit')
  const [selected, setSelected] = useState(entries[0]?.key || '')
  const [owner, setOwner] = useState<string | null>(null)
  const [phone, setPhone] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const fieldList = useRef<HTMLSelectElement>(null)
  const inspector = useRef<HTMLElement>(null)
  const playback = useRef<(() => void) | undefined>(undefined)
  const instance = useId()
  const currentEntry = entries.find(entry => entry.key === selected) ?? entries[0]
  const key = currentEntry?.key
  const settingsLabel = zh ? '編輯網站資訊' : 'Edit site information'
  const otherLabel = canvas.otherSlug === 'contact'
    ? (zh ? '編輯聯絡區塊' : 'Edit Contact section')
    : (zh ? '編輯關於我們' : 'Edit About introduction')

  const choose = useCallback((next: string) => {
    setSelected(next)
    setOwner(null)
    setTab('edit')
  }, [])

  const stopPreview = useCallback(() => {
    playback.current?.()
    playback.current = undefined
  }, [])

  // Typing, switching fields or leaving this canvas restores the editable heading.
  useEffect(() => stopPreview, [frame, key, tab, owner, currentEntry?.value, stopPreview])

  function previewHeadline(effect?: HeadlineEffect) {
    stopPreview()
    if (!effect || !key || !frame) return
    const slot = frame.querySelector<HTMLElement>(`[data-canvas-slot="${CSS.escape(key)}"]`)
    const heading = slot?.closest('h1')
    if (!slot || !heading) return
    heading.scrollIntoView({block: 'nearest'})
    playback.current = playHeadlineEffect(heading, effect, frame.documentElement.lang, false, slot.dataset.placeholder)
  }

  useEffect(() => {
    if (!frame) return
    const byKey = new Map(entries.map(entry => [entry.key, entry]))
    for (const el of frame.querySelectorAll<HTMLElement>('[data-canvas-slot]')) {
      const entry = byKey.get(el.dataset.canvasSlot!)
      if (!entry) continue
      const label = slots[entry.key]?.label || entry.label
      el.setAttribute('aria-label', label)
      el.tabIndex = 0
      el.toggleAttribute('data-selected', !owner && key === entry.key)
      el.setAttribute('data-placeholder', label)
      if (entry.kind === 'text') {
        el.contentEditable = readOnly ? 'false' : 'plaintext-only'
        el.setAttribute('role', 'textbox')
        el.setAttribute('aria-readonly', String(readOnly))
        if ((frame.activeElement !== el || !frame.hasFocus()) && el.textContent !== entry.value) el.textContent = entry.value
      } else {
        el.setAttribute('role', 'button')
        if (entry.kind === 'image') {
          const src = mediaUrl(entry.value)
          if (!src) el.removeAttribute('src')
          else if (src !== el.getAttribute('src')) el.setAttribute('src', src)
          el.setAttribute('alt', entry.alt || (src ? '' : label))
          el.title = entry.title || label
        }
      }
    }
  }, [frame, entries, slots, key, owner, readOnly])

  useEffect(() => {
    if (!frame) return
    const element = (event: Event) => event.target && 'closest' in event.target ? event.target as HTMLElement : null
    function openInspector(scroll: boolean) {
      setInspectorOpen(true)
      if (scroll && window.matchMedia('(max-width:900px)').matches) {
        inspector.current?.scrollIntoView({block: 'nearest'})
      }
    }
    function activate(event: Event) {
      stopPreview()
      const target = element(event)
      const slot = target?.closest<HTMLElement>('[data-canvas-slot]')
      if (slot?.dataset.canvasSlot) {
        choose(slot.dataset.canvasSlot)
        if (slot.dataset.kind !== 'text') openInspector(event.type !== 'focusin')
        return
      }
      const region = target?.closest<HTMLElement>('[data-canvas-owner]')
      if (region) {
        setOwner(region.dataset.canvasOwner!)
        setTab('edit')
        openInspector(event.type !== 'focusin')
      }
    }
    function input(event: Event) {
      const slot = element(event)?.closest<HTMLElement>('[data-kind="text"][data-canvas-slot]')
      if (slot && !readOnly && !('isComposing' in event && event.isComposing)) {
        edit(slot.dataset.canvasSlot!, slot.innerText)
      }
    }
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setTab('edit')
        openInspector(false)
        requestAnimationFrame(() => fieldList.current?.focus())
        return
      }
      if (element(event)?.closest('[data-kind="text"]')) return
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        activate(event)
      }
    }
    const prevent = (event: Event) => event.preventDefault()
    for (const el of frame.querySelectorAll<HTMLElement>('[data-canvas-owner]')) {
      const label = el.dataset.canvasOwner === 'settings' ? settingsLabel : otherLabel
      el.tabIndex = 0
      el.setAttribute('aria-label', label)
      el.title = label
    }
    frame.addEventListener('click', activate)
    frame.addEventListener('focusin', activate)
    frame.addEventListener('input', input)
    frame.addEventListener('compositionend', input)
    frame.addEventListener('keydown', keydown)
    frame.addEventListener('submit', prevent)
    frame.addEventListener('drop', prevent)
    return () => {
      frame.removeEventListener('click', activate)
      frame.removeEventListener('focusin', activate)
      frame.removeEventListener('input', input)
      frame.removeEventListener('compositionend', input)
      frame.removeEventListener('keydown', keydown)
      frame.removeEventListener('submit', prevent)
      frame.removeEventListener('drop', prevent)
    }
  }, [frame, choose, edit, readOnly, settingsLabel, otherLabel, stopPreview])

  const groups = new Map<string, {section: string; entries: ReferenceEdit[]}>()
  for (const entry of entries) {
    const slot = slots[entry.key]
    const id = slot?.sectionID || 'other'
    const group = groups.get(id) || {section: slot?.section || (zh ? '頁面內容' : 'Page content'), entries: []}
    group.entries.push(entry)
    groups.set(id, group)
  }
  const linkKey = key && frame?.querySelector<HTMLElement>(`span[data-canvas-slot="${CSS.escape(key)}"]`)
    ?.closest<HTMLElement>('a[data-canvas-slot]')?.dataset.canvasSlot
  return <div className="site-editor-workspace">
    <section className="site-editor-stage" aria-label={zh ? '編輯畫布' : 'Editing canvas'}>
      <div className="site-editor-canvas-tools">
        <strong>{zh ? '頁面畫布' : 'Page canvas'}</strong>
        <div role="group" aria-label={zh ? '畫布寬度' : 'Canvas width'}>
          <button type="button" aria-pressed={!phone} onClick={() => setPhone(false)}>{zh ? '適應寬度' : 'Fit'}</button>
          <button type="button" aria-pressed={phone} onClick={() => setPhone(true)}>{zh ? '手機' : 'Phone'}</button>
        </div>
      </div>
      <iframe ref={attachFrame} title={zh ? '可編輯的頁面預覽' : 'Editable page canvas'} className={phone ? 'site-editor-phone' : undefined}
        sandbox="allow-same-origin" referrerPolicy="no-referrer" srcDoc={html}
        onLoad={event => setFrame(event.currentTarget.contentDocument)} />
    </section>
    <aside className="site-editor-inspector" ref={inspector}>
      <button type="button" className="site-editor-inspector-toggle" aria-expanded={inspectorOpen}
        aria-controls={instance + '-panel'} onClick={() => setInspectorOpen(!inspectorOpen)}>
        {zh ? '頁面與編輯工具' : 'Pages and editing tools'} <span aria-hidden="true">{inspectorOpen ? '−' : '+'}</span>
      </button>
      <div id={instance + '-panel'} className="site-editor-inspector-body" data-expanded={inspectorOpen}>
        <div className="site-editor-tabs" aria-label={zh ? '頁面工具' : 'Page tools'} role="group">
          <button type="button" aria-pressed={tab === 'edit'} onClick={() => setTab('edit')}>{zh ? '編輯' : 'Edit'}</button>
          <button type="button" aria-pressed={tab === 'pages'} onClick={() => setTab('pages')}>{zh ? '頁面' : 'Pages'}</button>
        </div>
        {tab === 'pages' ? pagesPanel : <div className="site-editor-properties">
          <label htmlFor={instance}>{zh ? '選擇要編輯的內容' : 'Choose what to edit'}</label>
          <select id={instance} ref={fieldList} value={owner ? '' : key || ''} onChange={event => {
            const value = event.target.value
            choose(value)
            frame?.querySelector(`[data-canvas-slot="${CSS.escape(value)}"]`)?.scrollIntoView({block: 'nearest'})
          }}>
            {(owner || !key) && <option value="">{zh ? '選擇內容' : 'Select an item'}</option>}
            {[...groups].map(([id, group]) => <optgroup key={id} label={group.section}>{group.entries.map(entry =>
              <option key={entry.key} value={entry.key}>{fieldChoice(entry, slots)}</option>)}</optgroup>)}
          </select>
          {owner ? <p>{owner === 'settings' ? (zh ? '這個區域由全站共用。' : 'This area is shared across the website.')
            : (zh ? '這個區塊在另一個頁面中編輯。' : 'Open the related page to edit this section.')}</p>
            : key && <HeadlinePreviewContext.Provider value={frame ? previewHeadline : undefined}>
              {controls(key)}
            </HeadlinePreviewContext.Provider>}
          {!owner && linkKey && <button type="button" className="site-editor-link-edit"
            onClick={() => choose(linkKey)}>{zh ? '更改連結網址' : 'Change link address'}</button>}
          {(canvas.settingsHref || canvas.otherHref) && <div className="site-editor-related">
            {canvas.settingsHref && <a href={canvas.settingsHref}>{settingsLabel}</a>}
            {canvas.otherHref && <a href={canvas.otherHref}>{otherLabel}</a>}
          </div>}
        </div>}
      </div>
    </aside>
  </div>
}
