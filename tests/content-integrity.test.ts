import {test} from 'node:test'
import assert from 'node:assert/strict'
import {APIError, ValidationError, type CollectionBeforeValidateHook, type PayloadRequest, type SanitizedCollectionConfig} from 'payload'
import {
  SITE_SETTINGS_KEY, canCreateSiteSettings, contentIntegrityAfterError,
  contentIntegrityMessages, ensureSiteSettingsSingleton, normalizePageSlug,
  preventSiteSettingsDeletion, protectPageSlug, siteSettingsSingletonField,
} from '../src/cms/content-integrity'
import {defaults} from '../src/content/fixtures'
import {referencePath, referenceSlug} from '../src/content/reference/routes'

type HookArgs = Parameters<CollectionBeforeValidateHook>[0]
type CountArgs = {collection: string; where?: {slug?: {equals: string}}; overrideAccess?: boolean; trash?: boolean; req?: unknown}
type FindByIDArgs = {id: number | string; draft?: boolean; overrideAccess?: boolean; req?: unknown}

function request({count = 0, mainSlug = 'about', authenticated = true} = {}) {
  const counts: CountArgs[] = []
  const reads: FindByIDArgs[] = []
  const req = {
    user: authenticated ? {id: 1} : null,
    locale: 'en', context: {},
    payload: {
      count: async (args: CountArgs) => {counts.push(args); return {totalDocs: count}},
      findByID: async (args: FindByIDArgs) => {reads.push(args); return {id: args.id, slug: mainSlug}},
    },
  } as unknown as PayloadRequest
  return {req, counts, reads}
}

function args(req: PayloadRequest, data: HookArgs['data'], options: Partial<HookArgs> = {}): HookArgs {
  return {req, data, operation: 'create', collection: {slug: 'pages'} as SanitizedCollectionConfig, context: {}, ...options}
}

function fieldFailure(message: string, status = 400) {
  return (error: unknown) => {
    assert.ok(error instanceof ValidationError)
    assert.equal(error.message, message)
    assert.equal(error.status, status)
    assert.equal(error.data.errors[0].message, message)
    return true
  }
}

test('page slug normalization keeps one unambiguous stored form', () => {
  assert.equal(normalizePageSlug('  About-Our-Team  '), 'about-our-team')
  assert.equal(normalizePageSlug('home'), 'home')
  assert.equal(normalizePageSlug('news--118'), 'news--118')
  assert.equal(normalizePageSlug('events--lego--competition--2025-26--fll-championship-2025-26'), 'events--lego--competition--2025-26--fll-championship-2025-26')
  for (const value of [undefined, null, 10, {}, [], '', '  ', '/about', 'about/', 'news/118', 'news\\118', 'news%2f118', 'news%252f118', '..', 'a.b', '-about', 'about-', 'a---b', 'a----b', 'news--', '--news', 'about?x=1', 'about#top', 'a_b', 'a:b', 'new page', 'new\npage', '關於我們']) {
    assert.throws(() => normalizePageSlug(value), fieldFailure(contentIntegrityMessages.slugInvalid), String(value))
  }
})

test('all starter pages keep their exact routes in both languages', () => {
  assert.deepEqual(defaults.en.pages.map(page => page.slug), defaults['zh-Hant'].pages.map(page => page.slug))
  for (const locale of ['zh-Hant', 'en'] as const) {
    for (const page of defaults[locale].pages) {
      assert.equal(normalizePageSlug(page.slug), page.slug, `${locale}: ${page.slug}`)
      assert.equal(referenceSlug(referencePath(page).split('/').filter(Boolean)), page.slug)
    }
  }
})

test('singleton key is queryable and unique while hidden from the admin form', () => {
  assert.equal(siteSettingsSingletonField.name, 'singletonKey')
  assert.equal(siteSettingsSingletonField.defaultValue, SITE_SETTINGS_KEY)
  assert.equal(siteSettingsSingletonField.unique, true)
  assert.equal(siteSettingsSingletonField.index, true)
  assert.equal(siteSettingsSingletonField.required, true)
  assert.notEqual(siteSettingsSingletonField.hidden, true)
  assert.equal(siteSettingsSingletonField.admin?.hidden, true)
  assert.ok(!siteSettingsSingletonField.localized)
})

test('settings create access counts unpublished records and denies anonymous users', async () => {
  const anonymous = request({authenticated: false})
  assert.equal(await canCreateSiteSettings({req: anonymous.req}), false)
  assert.equal(anonymous.counts.length, 0)
  for (const count of [0, 1, 2]) {
    const state = request({count})
    assert.equal(await canCreateSiteSettings({req: state.req}), count === 0)
    assert.equal(state.counts[0].collection, 'site-settings')
    assert.equal(state.counts[0].overrideAccess, true)
    assert.equal(state.counts[0].trash, true)
    assert.equal(state.counts[0].req, state.req)
    assert.equal(state.counts[0].where, undefined)
  }
})

test('settings duplicate creation is blocked for public and draft writes', async () => {
  for (const _status of ['draft', 'published']) {
    const {req} = request({count: 1})
    await assert.rejects(() => ensureSiteSettingsSingleton(args(req, {_status, singletonKey: 'different'})), fieldFailure(contentIntegrityMessages.settingsExists, 409))
  }
})

test('all settings write paths reset submitted keys, including concurrent initial drafts', async () => {
  const state = request()
  const [first, second] = await Promise.all([
    ensureSiteSettingsSingleton(args(state.req, {_status: 'draft', singletonKey: null})),
    ensureSiteSettingsSingleton(args(state.req, {_status: 'draft', singletonKey: 'other'})),
  ])
  // Both preflights may pass. Both writes necessarily hit the SAME unique key.
  assert.equal(first.singletonKey, SITE_SETTINGS_KEY)
  assert.equal(second.singletonKey, SITE_SETTINGS_KEY)
  const update = await ensureSiteSettingsSingleton(args(state.req, {brand: 'Updated', singletonKey: 'tampered'}, {operation: 'update', originalDoc: {id: 1}}))
  assert.equal(update.singletonKey, SITE_SETTINGS_KEY)
  assert.equal(update.brand, 'Updated')
  assert.equal(state.counts.length, 2)
})

test('settings deletion fails even when Local API access is overridden', () => {
  const {req} = request()
  assert.throws(() => preventSiteSettingsDeletion({req, id: 1, context: {}, collection: {slug: 'site-settings'} as SanitizedCollectionConfig}), (error: unknown) => {
    assert.ok(error instanceof APIError)
    assert.equal(error.status, 409)
    assert.equal(error.isPublic, true)
    assert.equal(error.message, contentIntegrityMessages.settingsDelete)
    return true
  })
})

test('new page draft requires a valid slug and checks the canonical key across all statuses', async () => {
  const state = request()
  const result = await protectPageSlug(args(state.req, {_status: 'draft', slug: '  New-Page  ', title: 'English'}))
  assert.equal(result.slug, 'new-page')
  assert.equal(result.title, 'English')
  assert.deepEqual(state.counts[0].where, {slug: {equals: 'new-page'}})
  assert.equal(state.counts[0].overrideAccess, true)
  assert.equal(state.counts[0].req, state.req)
  await assert.rejects(() => protectPageSlug(args(state.req, {_status: 'draft'})), fieldFailure(contentIntegrityMessages.slugInvalid))
  const occupied = request({count: 1})
  await assert.rejects(() => protectPageSlug(args(occupied.req, {_status: 'draft', slug: 'ABOUT'})), fieldFailure(contentIntegrityMessages.slugExists, 409))
})

test('nested -- slugs are admitted for actual reference imports, with localized data supported', async () => {
  const {req} = request()
  await assert.rejects(() => protectPageSlug(args(req, {slug: 'new--page', sections: []})), fieldFailure(contentIntegrityMessages.slugNested))
  for (const page of defaults.en.pages) {
    const result = await protectPageSlug(args(req, {...page, _status: 'draft'}))
    assert.equal(result.slug, page.slug)
  }
  const page = {...defaults.en.pages[0], slug: 'news--example'}
  assert.equal((await protectPageSlug(args(req, {slug: page.slug, sections: {en: page.sections, 'zh-Hant': page.sections}}))).slug, page.slug)
})

test('page edits preserve the main record address and bilingual content', async () => {
  const state = request()
  for (const locale of ['en', 'zh-Hant'] as const) {
    state.req.locale = locale
    const result = await protectPageSlug(args(state.req, {title: locale, _status: 'draft'}, {operation: 'update', originalDoc: {id: 7, slug: 'stale-draft-address'}}))
    assert.equal(result.slug, 'about')
    assert.equal(result.title, locale)
  }
  for (const read of state.reads) {
    assert.equal(read.id, 7)
    assert.equal(read.draft, false)
    assert.equal(read.overrideAccess, true)
    assert.equal(read.req, state.req)
  }
  assert.equal(state.counts.length, 0)
  const equivalent = await protectPageSlug(args(state.req, {slug: ' ABOUT '}, {operation: 'update', originalDoc: {id: 7}}))
  assert.equal(equivalent.slug, 'about')
})

test('drafts, publishing and restored versions cannot rename a reserved page address', async () => {
  for (const _status of ['draft', 'published']) {
    const state = request()
    state.req.context.isRestoringVersion = true
    await assert.rejects(() => protectPageSlug(args(state.req, {_status, slug: 'other-address'}, {operation: 'update', originalDoc: {id: 7, slug: 'other-address'}})), fieldFailure(contentIntegrityMessages.slugImmutable))
    await assert.rejects(() => protectPageSlug(args(state.req, {_status, slug: null}, {operation: 'update', originalDoc: {id: 7}})), fieldFailure(contentIntegrityMessages.slugInvalid))
  }
  const {req} = request()
  await assert.rejects(() => protectPageSlug(args(req, {slug: 'about'}, {operation: 'update'})), fieldFailure(contentIntegrityMessages.slugImmutable))
})

test('database unique races return deterministic native field errors', async () => {
  const {req} = request()
  for (const [collection, tableName, path, message, visiblePath] of [
    ['site-settings', 'site_settings', 'singletonKey', contentIntegrityMessages.settingsExists, 'brand'],
    ['site-settings', 'site_settings', 'singleton_key', contentIntegrityMessages.settingsExists, 'brand'],
    ['pages', 'pages', 'slug', contentIntegrityMessages.slugExists, 'slug'],
  ]) {
    const error = new ValidationError({collection, errors: [{tableName, path, message: 'Value must be unique'}]})
    const response = await contentIntegrityAfterError({collection: {slug: collection} as SanitizedCollectionConfig, context: {}, req, error})
    assert.equal(response?.status, 409)
    assert.deepEqual(response?.response?.errors, [{name: 'ValidationError', message, data: {collection, errors: [{path: visiblePath, message}]}}])
  }
})

test('error formatting leaves invalid slugs, other fields and unrelated errors intact', async () => {
  const {req} = request()
  const collection = {slug: 'pages'} as SanitizedCollectionConfig
  for (const error of [
    new Error('database unavailable'),
    new ValidationError({collection: 'pages', errors: [{path: 'slug', message: contentIntegrityMessages.slugInvalid}]}),
    new ValidationError({collection: 'pages', errors: [{path: 'title', tableName: 'pages', message: 'Invalid title'}]}),
    new ValidationError({collection: 'pages', errors: [{path: 'slug', tableName: '_pages_v', message: 'Other version issue'}]}),
  ]) {
    assert.equal(await contentIntegrityAfterError({collection, context: {}, req, error}), undefined)
  }
})
