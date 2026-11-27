'use client'

import {useForm} from '@payloadcms/ui'
import {useCallback, useLayoutEffect, useState, useSyncExternalStore} from 'react'
import {createPageChangeHistory, pageFieldsSignature, type ChangeScope} from './page-change-history'

/** Mount within a document/locale-keyed toolbar so undo never crosses translations. */
export function usePageChangeHistory(signature: string, modified: boolean, ready: boolean, scope: ChangeScope = 'pages') {
  const {getFields, dispatchFields, setModified} = useForm()
  const [history] = useState(() => createPageChangeHistory(scope))
  const canUndo = useSyncExternalStore(history.subscribe, history.canUndo, history.canUndo)
  useLayoutEffect(() => {
    if (ready) history.observe(getFields(), modified)
  }, [getFields, history, modified, ready, signature])

  const undo = useCallback((savedSignature?: string) => {
    if (!ready) return
    const restored = history.undo(getFields())
    if (!restored) return
    dispatchFields({type: 'REPLACE_STATE', state: restored, optimize: false})
    // Until a write is confirmed, the restored values still need to be saved.
    setModified(savedSignature === undefined || pageFieldsSignature(restored, scope) !== savedSignature)
  }, [dispatchFields, getFields, history, ready, scope, setModified])

  const reset = useCallback(() => history.reset(getFields()), [getFields, history])
  return {canUndo, undo, reset, checkpoint: history.checkpoint}
}
