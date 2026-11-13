import {
  APIError,
  ValidationError,
  type Access,
  type CollectionAfterErrorHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionBeforeValidateHook,
  type TextField,
} from 'payload'
import {referenceMarker} from '../content/reference/routes'

export const SITE_SETTINGS_KEY = 'site-settings'
export const contentIntegrityMessages = {
  settingsExists: 'Site settings already exist. Open the existing settings to edit either language.',
  settingsDelete: 'Site settings cannot be deleted. Edit the existing settings instead.',
  slugInvalid: 'Use letters a-z, numbers and single hyphens. Imported nested routes use exactly two hyphens between path segments. Do not include spaces, slashes, URL escapes or punctuation.',
  slugExists: 'This page address is already used, including by a draft. Open the existing page or choose another address.',
  slugImmutable: 'Page addresses are fixed after creation, including drafts. Edit the content in either language using the existing address.',
  slugNested: 'Nested addresses using -- are reserved for imported reference pages. Use a single path segment for a new page.',
} as const

/** The database migration must also enforce NOT NULL and the constant value. */
export const siteSettingsSingletonField: TextField = {
  name: 'singletonKey',
  type: 'text',
  required: true,
  defaultValue: SITE_SETTINGS_KEY,
  unique: true,
  index: true,
  // Field-level hidden would also forbid anonymous queries by this public key.
  admin: {hidden: true, disableListColumn: true, disableListFilter: true},
  access: {create: () => false, update: () => false},
}

function fieldError(collection: string, path: string, message: string, status = 400) {
  const error = new ValidationError({collection, errors: [{path, message}]})
  error.message = message
  error.status = status
  return error
}

export const canCreateSiteSettings: Access = async ({req}) => {
  if (!req.user) return false
  const {totalDocs} = await req.payload.count({
    collection: 'site-settings', overrideAccess: true, trash: true, req,
  })
  return totalDocs === 0
}

/**
 * Run on beforeValidate AND beforeChange: draft saves skip field validation.
 * The unique constant column, rather than this preflight, arbitrates races.
 */
export const ensureSiteSettingsSingleton: CollectionBeforeValidateHook & CollectionBeforeChangeHook = async ({data, operation, req}) => {
  if (operation === 'create') {
    const {totalDocs} = await req.payload.count({
      collection: 'site-settings', overrideAccess: true, trash: true, req,
    })
    if (totalDocs > 0) {
      throw fieldError('site-settings', 'brand', contentIntegrityMessages.settingsExists, 409)
    }
  }
  // Collection hooks run after field access control, so callers cannot change it.
  return {...data, singletonKey: SITE_SETTINGS_KEY}
}

/** Also blocks Local API calls that explicitly override collection access. */
export const preventSiteSettingsDeletion: CollectionBeforeDeleteHook = () => {
  throw new APIError(contentIntegrityMessages.settingsDelete, 409, undefined, true)
}

/** Do not silently replace punctuation: that could claim an existing route. */
export function normalizePageSlug(value: unknown): string {
  if (typeof value !== 'string') {
    throw fieldError('pages', 'slug', contentIntegrityMessages.slugInvalid)
  }
  const slug = value.trim().toLowerCase()
  // -- encodes a path boundary in the imported reference archive. A segment
  // cannot start/end in a hyphen, so --- and ambiguous boundaries are rejected.
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*(?:--[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(slug)) {
    throw fieldError('pages', 'slug', contentIntegrityMessages.slugInvalid)
  }
  return slug
}

function hasReferenceSections(sections: unknown): boolean {
  if (Array.isArray(sections)) {
    return sections.some(section => typeof section === 'object' && section !== null && section.eyebrow === referenceMarker)
  }
  // Local API imports can provide locale:'all' data.
  if (typeof sections === 'object' && sections !== null) {
    return Object.values(sections).some(hasReferenceSections)
  }
  return false
}

/**
 * Main-table slugs reserve routes even when the document is still a draft.
 * Keep them fixed: draft updates only write the versions table in Payload,
 * whose slug indexes are deliberately non-unique. A draft rename would lose
 * the database reservation and could conflict with another concurrent save.
 */
export const protectPageSlug: CollectionBeforeValidateHook & CollectionBeforeChangeHook = async ({data, operation, originalDoc, req}) => {
  if (operation === 'update') {
    if (originalDoc?.id === undefined || originalDoc.id === null) {
      throw fieldError('pages', 'slug', contentIntegrityMessages.slugImmutable)
    }
    // originalDoc can contain a historical/draft slug. Read the authoritative
    // main record, using the current transaction and bypassing public filters.
    const existing = await req.payload.findByID({
      collection: 'pages', id: originalDoc.id, draft: false,
      overrideAccess: true, depth: 0, select: {slug: true}, req,
    })
    const slug = normalizePageSlug(data?.slug === undefined ? existing.slug : data.slug)
    if (slug !== existing.slug) {
      throw fieldError('pages', 'slug', contentIntegrityMessages.slugImmutable)
    }
    return {...data, slug: existing.slug}
  }

  const slug = normalizePageSlug(data?.slug)
  if (slug.includes('--') && !hasReferenceSections(data?.sections)) {
    throw fieldError('pages', 'slug', contentIntegrityMessages.slugNested)
  }
  const {totalDocs} = await req.payload.count({
    collection: 'pages', where: {slug: {equals: slug}},
    overrideAccess: true, trash: true, req,
  })
  if (totalDocs > 0) {
    throw fieldError('pages', 'slug', contentIntegrityMessages.slugExists, 409)
  }
  return {...data, slug}
}

/** Preserve native field feedback for the losing side of a DB unique race. */
export const contentIntegrityAfterError: CollectionAfterErrorHook = ({collection, error}) => {
  if (!(error instanceof ValidationError)) return
  const duplicate = error.data.errors.some(field => (
    collection.slug === 'site-settings' && field.tableName === 'site_settings' &&
    ['singletonKey', 'singleton_key'].includes(field.path)
  ) || (
    collection.slug === 'pages' && field.tableName === 'pages' && field.path === 'slug'
  ))
  if (!duplicate) return
  const isSettings = collection.slug === 'site-settings'
  const path = isSettings ? 'brand' : 'slug'
  const message = isSettings ? contentIntegrityMessages.settingsExists : contentIntegrityMessages.slugExists
  return {
    status: 409,
    response: {errors: [{name: 'ValidationError', message, data: {
      collection: collection.slug, errors: [{path, message}],
    }}]},
  }
}
