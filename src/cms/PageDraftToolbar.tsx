'use client'

import {useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore} from 'react'
import {
  LivePreviewWindow, useConfig, useDocumentDrawerContext, useDocumentInfo, useForm, useFormFields,
  useFormInitializing, useFormModified, useLivePreviewContext, useLocale, useTranslation,
} from '@payloadcms/ui'
import {formatAdminURL} from 'payload/shared'
import type {EditViewProps} from 'payload'
import {EditingLanguage} from './PagePublishing'
import {PageChangesBar} from './PageChangesBar'
import {pageFieldsSignature} from './page-change-history'
import {createPageDraftQueue} from './page-draft-queue'
import {usePageChangeHistory} from './usePageChangeHistory'
import './page-draft-toolbar.css'

const pendingImage = '[data-editor-media-picker][aria-busy="true"]'

function waitForImage(form: HTMLFormElement) {
  return new Promise<boolean>(resolve => {
    const observer = new MutationObserver(() => {
      if (form.querySelector(pendingImage)) return
      observer.disconnect()
      resolve(!form.querySelector('[data-editor-media-picker][data-image-error]'))
    })
    observer.observe(form, {subtree: true, childList: true, attributes: true, attributeFilter: ['aria-busy','data-image-error']})
  })
}

export function PageDraftToolbar() {
  const {id} = useDocumentInfo()
  const {drawerSlug} = useDocumentDrawerContext()
  const locale = useLocale().code
  // A new page needs an explicit first draft, with a name and a permanent address.
  return id && !drawerSlug ? <SavedPageToolbar key={`${id}/${locale}`} id={id} locale={locale} /> : null
}

export function PagePreviewWindow(props: EditViewProps) {
  const {id} = useDocumentInfo()
  const {code} = useLocale()
  return <PagePreviewSession key={`${id}/${code}`} {...props} />
}

function PagePreviewSession(props: EditViewProps) {
  const {isLivePreviewing, setIsLivePreviewing} = useLivePreviewContext()
  const [enteredEditMode, setEnteredEditMode] = useState(!isLivePreviewing)
  if (!isLivePreviewing && !enteredEditMode) setEnteredEditMode(true)
  // A remembered CMS preview preference must not open or request a private preview on entry.
  useLayoutEffect(() => { setIsLivePreviewing(false) }, [setIsLivePreviewing])
  return enteredEditMode && isLivePreviewing ? <LivePreviewWindow {...props} /> : null
}

function SavedPageToolbar({id, locale}: {id: number | string; locale: string}) {
  const {config: {routes: {api}}} = useConfig()
  const {
    hasPublishedDoc, hasPublishPermission, hasSavePermission, initialData, setHasPublishedDoc,
    setMostRecentVersionIsAutosaved, setUnpublishedVersionCount, unpublishedVersionCount,
  } = useDocumentInfo()
  const form = useForm()
  const modified = useFormModified()
  const initializing = useFormInitializing()
  const title = useFormFields(([fields]) => fields.title?.value)
  // Changes to errors, timestamps and other server bookkeeping must never trigger a draft.
  const signature = useFormFields(([fields]) => pageFieldsSignature(fields))
  const {canUndo, undo: undoLastEdit, reset, checkpoint} = usePageChangeHistory(signature, modified, !initializing && Boolean(hasSavePermission))
  const {url, isLivePreviewing, setIsLivePreviewing, setPreviewWindowType} = useLivePreviewContext()
  const zh = useTranslation().i18n.language === 'zh-TW'
  const [busy, setBusy] = useState(false)
  const [waitingForImage, setWaitingForImage] = useState(false)
  const [publishFailed, setPublishFailed] = useState(false)
  const locked = useRef(false)
  const revision = useRef<string | undefined>(initialData?.updatedAt)
  useLayoutEffect(() => { revision.current ??= initialData?.updatedAt }, [initialData?.updatedAt])
  const apiURL = formatAdminURL({apiRoute: api, path: `/pages/${encodeURIComponent(id)}?depth=0&locale=${encodeURIComponent(locale)}`})
  function saveURL() {
    return apiURL + '&editorRevision=' + encodeURIComponent(revision.current ?? '')
  }
  const save = async () => {
    form.setBackgroundProcessing(true)
    try {
      const response = await form.submit({
        action: saveURL() + '&draft=true&fallback-locale=null', method: 'PATCH',
        overrides: {_status: 'draft'}, skipValidation: true, disableSuccessStatus: true,
        disableFormWhileProcessing: false, acceptValues: {overrideLocalChanges: false},
        context: {getDocPermissions: false},
      })
      if (!response?.res.ok) {
        form.setModified(true)
        return false
      }
      revision.current = response.res.headers.get('X-Page-Revision') ?? revision.current
      setUnpublishedVersionCount(count => count + 1)
      setPublishFailed(false)
      return true
    } finally {
      form.setBackgroundProcessing(false)
    }
  }
  const [queue] = useState(() => createPageDraftQueue(save))
  useLayoutEffect(() => { queue.setSave(save) })
  const draft = useSyncExternalStore(queue.subscribe, queue.getState, queue.getState)
  useLayoutEffect(() => {
    if (!initializing && hasSavePermission) queue.observe(signature, modified)
  }, [queue, signature, modified, initializing, hasSavePermission])
  useEffect(() => () => queue.clearTimer(), [queue])

  const afterDraft = useCallback(async (action: () => void | Promise<void>) => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    try {
      const element = form.formRef.current
      if (element?.querySelector(pendingImage)) {
        setWaitingForImage(true)
        if (!await waitForImage(element)) return
        queue.observe(pageFieldsSignature(form.getFields()), true)
      }
      if (await queue.flush()) await action()
    } finally {
      locked.current = false
      setWaitingForImage(false)
      setBusy(false)
    }
  }, [queue, form])

  const saveNow = useCallback(() => { void afterDraft(checkpoint) }, [afterDraft, checkpoint])

  function undo() {
    const restore = () => undoLastEdit(queue.getSavedSignature())
    if (form.formRef.current?.querySelector(pendingImage)) {
      void afterDraft(restore)
    } else {
      restore()
    }
  }

  useEffect(() => {
    const pending = () => queue.hasUnsaved() || locked.current || Boolean(form.formRef.current?.querySelector(pendingImage))
    const leave = (event: Event, target: URL) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      void afterDraft(() => { window.location.assign(target.href) })
    }
    const click = (event: MouseEvent) => {
      if (!pending() || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
      if (!anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return
      const target = new URL(anchor.href)
      if (!['http:','https:'].includes(target.protocol)) return
      if (target.origin === location.origin && target.pathname === location.pathname && target.search === location.search) return
      leave(event, target)
    }
    const submit = (event: SubmitEvent) => {
      const element = event.target
      if (!(element instanceof HTMLFormElement)) return
      if (element === form.formRef.current) {
        // Enter in a text field saves privately; publishing requires the Publish button.
        event.preventDefault()
        event.stopImmediatePropagation()
        saveNow()
        return
      }
      if (!pending() || !element.matches('.workspace-language') || element.method !== 'get') return
      const target = new URL(element.action)
      target.search = ''
      for (const [key, value] of new FormData(element, event.submitter)) {
        if (typeof value === 'string') target.searchParams.append(key, value)
      }
      leave(event, target)
    }
    const shortcut = (event: KeyboardEvent) => {
      if ((!event.metaKey && !event.ctrlKey) || event.key.toLowerCase() !== 's') return
      if (event.target instanceof Element && event.target.closest('[role="dialog"], .drawer')) return
      event.preventDefault()
      event.stopImmediatePropagation()
      saveNow()
    }
    const unload = (event: BeforeUnloadEvent) => {
      if (queue.hasUnsaved() || form.formRef.current?.querySelector(pendingImage)) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    window.addEventListener('click', click, true)
    window.addEventListener('submit', submit, true)
    window.addEventListener('keydown', shortcut, true)
    window.addEventListener('beforeunload', unload)
    return () => {
      window.removeEventListener('click', click, true)
      window.removeEventListener('submit', submit, true)
      window.removeEventListener('keydown', shortcut, true)
      window.removeEventListener('beforeunload', unload)
    }
  }, [queue, afterDraft, saveNow, form.formRef])

  async function publish() {
    const response = await form.submit({action: saveURL(), method: 'PATCH', overrides: {_status: 'published'}})
    setPublishFailed(!response?.res.ok)
    if (response?.res.ok) {
      revision.current = response.res.headers.get('X-Page-Revision') ?? revision.current
      setHasPublishedDoc(true)
      setMostRecentVersionIsAutosaved(false)
      setUnpublishedVersionCount(0)
      reset()
    }
  }

  const status = waitingForImage ? (zh ? '正在載入所選圖片…' : 'Loading selected image…')
    : draft === 'error' ? (zh ? '草稿儲存失敗' : 'Draft could not be saved')
    : draft === 'saving' ? (zh ? '正在儲存…' : 'Saving…')
    : draft === 'pending' ? (zh ? '尚有未儲存的變更' : 'Unsaved changes')
    : publishFailed ? (zh ? '發佈失敗，草稿已儲存' : 'Publish failed. Draft saved')
    : !hasPublishedDoc || unpublishedVersionCount > 0 ? (zh ? '草稿已儲存' : 'Draft saved')
    : (zh ? '已發佈' : 'Published')
  const showChanges = hasSavePermission && (canUndo || draft !== 'saved')
  return <div className="page-draft-toolbar">
    <div className="page-draft-toolbar__document">
      <strong>{typeof title === 'string' && title.trim() || (zh ? '未命名頁面' : 'Untitled page')}</strong>
      <EditingLanguage />
    </div>
    {!showChanges && <span role="status" className="page-draft-toolbar__status">{status}</span>}
    <button type="button" disabled={busy || !url} aria-pressed={isLivePreviewing}
      onClick={() => void afterDraft(() => { setPreviewWindowType('iframe'); setIsLivePreviewing(!isLivePreviewing) })}>
      {isLivePreviewing ? (zh ? '關閉預覽' : 'Close preview') : (zh ? '預覽' : 'Preview')}
    </button>
    {hasPublishPermission && <button type="button" className="page-draft-toolbar__publish"
      disabled={busy || form.disabled || (!modified && draft === 'saved' && hasPublishedDoc && !unpublishedVersionCount)}
      onClick={() => void afterDraft(publish)}>{zh ? '發佈' : 'Publish'}</button>}
    {showChanges && <PageChangesBar zh={zh} status={status} error={draft === 'error' || publishFailed}
      canSave={!busy && !form.disabled && (draft === 'pending' || draft === 'error')}
      onSave={saveNow} canUndo={!busy && !form.disabled && canUndo} onUndo={undo} />}
  </div>
}
