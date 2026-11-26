import {sql, type PostgresAdapter} from '@payloadcms/db-postgres'
import {APIError, type CollectionAfterChangeHook, type CollectionBeforeOperationHook, type CollectionBeforeValidateHook} from 'payload'

// Lock before Payload reads the latest version. Two tabs with the same user ID
// share a native editing lock, so the second writer must see the first commit.
export const serializePageUpdate: CollectionBeforeOperationHook = async ({operation, args, req}) => {
  if (operation !== 'update' || !('id' in args) || args.id == null) return
  const transactionID = await req.transactionID
  if (transactionID == null) return
  const db = req.payload.db as Pick<PostgresAdapter, 'sessions' | 'execute'>
  await db.execute({db: db.sessions[transactionID].db,
    sql: sql`SELECT pg_advisory_xact_lock(hashtextextended(${'website:page-edit:' + args.id}, 0))`})
}

export const checkPageRevision: CollectionBeforeValidateHook = ({data, operation, originalDoc, req}) => {
  const expected = req.query?.editorRevision
  if (operation === 'update' && typeof expected === 'string' && expected !== originalDoc?.updatedAt) {
    throw new APIError(req.i18n?.language === 'zh-TW'
      ? '此頁面已在其他地方儲存。請先複製你的變更，再重新載入頁面，檢查最新版本。'
      : 'This page was saved elsewhere. Copy your edits, then reload the page to review the newer version.', 409, null, true)
  }
  return data
}

export const returnPageRevision: CollectionAfterChangeHook = ({doc, req}) => {
  // The native form consumes the response body. Return the committed version to
  // its caller, including when another keystroke has already queued the next save.
  if (typeof req.query?.editorRevision === 'string' && typeof doc.updatedAt === 'string') {
    req.responseHeaders ??= new Headers()
    req.responseHeaders.set('X-Page-Revision', doc.updatedAt)
  }
  return doc
}
