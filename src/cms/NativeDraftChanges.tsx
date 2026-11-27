'use client'

import {
  SaveDraftButton, useDocumentDrawerContext, useDocumentInfo, useForm, useFormFields, useFormInitializing,
  useFormModified, useFormProcessing, useLocale, useTranslation,
} from '@payloadcms/ui'
import {useLayoutEffect, useRef} from 'react'
import {PageChangesBar} from './PageChangesBar'
import {pageFieldsSignature, type ChangeScope} from './page-change-history'
import {usePageChangeHistory} from './usePageChangeHistory'

export function NativeDraftChanges() {
  const {collectionSlug, id} = useDocumentInfo()
  const {drawerSlug} = useDocumentDrawerContext()
  const {code} = useLocale()
  if (drawerSlug || (collectionSlug === 'pages' && id) ||
    (collectionSlug !== 'site-settings' && collectionSlug !== 'website-events' && collectionSlug !== 'pages')) {
    return <SaveDraftButton />
  }
  return <ManualDraftActions key={`${collectionSlug}/${id ?? 'new'}/${code}`} scope={collectionSlug} />
}

function ManualDraftActions({scope}: {scope: ChangeScope}) {
  const {disabled} = useForm()
  const initializing = useFormInitializing()
  const modified = useFormModified()
  const processing = useFormProcessing()
  const zh = useTranslation().i18n.language === 'zh-TW'
  const signature = useFormFields(([fields]) => pageFieldsSignature(fields, scope))
  const baseline = useRef<string | undefined>(undefined)
  const {canUndo, undo, reset} = usePageChangeHistory(signature, modified, !initializing && !disabled, scope)

  // These forms have an explicit first save or manual draft save. A successful
  // submission provides the next baseline; undoing back to it needs no write.
  useLayoutEffect(() => {
    if (initializing || processing) return
    if (!modified) {
      baseline.current = signature
      reset()
    }
  }, [initializing, processing, modified, signature, reset])

  if (initializing || (!processing && (!modified || disabled))) return <SaveDraftButton />
  return <PageChangesBar zh={zh} status={processing ? (zh ? '正在儲存…' : 'Saving…') : (zh ? '尚有未儲存的變更' : 'Unsaved changes')}
    canUndo={canUndo && !disabled && !processing} onUndo={() => undo(baseline.current)} saveButton={<SaveDraftButton />} />
}
