import {sql, type PostgresAdapter} from '@payloadcms/db-postgres'
import {ValidationError, type CollectionBeforeChangeHook, type PayloadRequest} from 'payload'

// The three collections have separate indexes but resolve to the same public URL.
// Hold the lock on the request's own database transaction through the eventual write.
async function lockEventAddress(req: PayloadRequest, slug: string) {
  const transactionID = await req.transactionID
  if (transactionID == null) return
  const postgres = req.payload.db as Pick<PostgresAdapter, 'sessions' | 'execute'>
  const transaction = postgres.sessions[transactionID].db
  await postgres.execute({db: transaction, sql: sql`SELECT pg_advisory_xact_lock(hashtextextended(${'website:/events/' + slug}, 0))`})
}

function unavailable(collection: string): never {
  throw new ValidationError({collection, errors: [{path: 'slug', message: 'This event address is already in use. Enter another address.'}]})
}

export async function reserveWebsiteEventAddress(req: PayloadRequest, slug: string) {
  await lockEventAddress(req, slug)
  const options = {overrideAccess: true, req: {transactionID: req.transactionID, locale: req.locale}}
  for (const collection of ['website-events', 'pages', 'events'] as const) {
    const address = collection === 'pages' ? `events--${slug}` : slug
    const match = await req.payload.count({...options, collection, where: {slug: {equals: address}}})
    if (match.totalDocs) unavailable('website-events')
  }
  // Legacy records can have unpublished URL changes that only exist in a version.
  const pending = await req.payload.find({...options, collection: 'events', draft: true, depth: 0, limit: 1,
    select: {slug: true}, where: {slug: {equals: slug}}})
  if (pending.totalDocs) unavailable('website-events')
}

export const protectExistingWebsiteEvent: CollectionBeforeChangeHook = async ({collection, data, originalDoc, req}) => {
  const address = data.slug ?? originalDoc?.slug
  if (typeof address !== 'string') return data
  let slug = address
  if (collection.slug === 'pages') {
    if (!address.startsWith('events--')) return data
    slug = address.slice('events--'.length)
  }
  // Only single-segment website event routes can overlap.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return data
  await lockEventAddress(req, slug)
  const conflict = await req.payload.count({
    collection: 'website-events', where: {slug: {equals: slug}}, overrideAccess: true, req,
  })
  if (conflict.totalDocs) unavailable(collection.slug)
  return data
}
