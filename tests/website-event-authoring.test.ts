import assert from 'node:assert/strict'
import {test} from 'node:test'
import {ValidationError, type CollectionBeforeChangeHook, type PayloadRequest} from 'payload'
import {prepareWebsiteEvent} from '../src/cms/website-events'
import {protectExistingWebsiteEvent} from '../src/cms/event-address'

type HookArgs = Parameters<CollectionBeforeChangeHook>[0]
const hookContext = (slug = 'website-events') => ({
  context: {}, collection: {slug} as HookArgs['collection'],
})
const saved = {
  id: 1, slug: 'space-camp', photo: 5, date: '2026-11-19',
  title: {en: 'Space camp', 'zh-Hant': '太空營'},
  summary: {en: 'An event for schools', 'zh-Hant': '學校活動'},
  body: {en: 'Launch a rocket.', 'zh-Hant': '發射火箭。'},
  photoAlt: {en: 'A rocket', 'zh-Hant': '一枚火箭'},
}

function request(previous: Record<string, unknown>, conflicts: string[] = []) {
  return {
    locale: 'en', payload: {
      findByID: async ({locale}: {locale?: string}) => locale === 'all' ? previous : {slug: previous.slug},
      count: async ({collection}: {collection: string}) => ({totalDocs: Number(conflicts.includes(collection))}),
      find: async () => ({totalDocs: Number(conflicts.includes('legacy-version'))}),
    },
  } as unknown as PayloadRequest
}

test('a first draft accepts a Chinese title without requiring an English URL or photo', async () => {
  const result = await prepareWebsiteEvent({
    ...hookContext(),
    data: {title: '太空營', _status: 'draft'}, operation: 'create', req: request({}),
  })
  assert.match(result.slug, /^event-[0-9a-f]{8}$/)
})

test('a publish merges the current language with the saved translation and reports missing content in either language', async () => {
  const args: HookArgs = {
    ...hookContext(),
    originalDoc: {id: 1, _status: 'draft'}, operation: 'update',
    req: request(saved), data: {_status: 'published', title: 'New title'},
  }
  const result = await prepareWebsiteEvent(args)
  assert.equal(result.title, 'New title')
  assert.equal(result.slug, saved.slug)
  const req = request({...saved, body: {en: 'Launch a rocket.', 'zh-Hant': ' '}})
  await assert.rejects(async () => prepareWebsiteEvent({...args, req, data: {_status: 'published', photo: null}}), error => {
    assert.ok(error instanceof ValidationError)
    assert.ok(error.data.errors.some(field => field.path === 'body' && field.message.includes('Traditional Chinese')))
    assert.ok(error.data.errors.some(field => field.path === 'photo'))
    return true
  })
})

test('an event cannot take the address of a different website event, imported event, legacy event or legacy draft', async () => {
  for (const conflict of ['website-events', 'pages', 'events', 'legacy-version']) {
    const args: HookArgs = {...hookContext(), data: {slug: 'space-camp', _status: 'draft'}, operation: 'create', req: request({}, [conflict])}
    await assert.rejects(async () => prepareWebsiteEvent(args), ValidationError)
  }
  for (const [collection, slug] of [['pages', 'events--space-camp'], ['events', 'space-camp']]) {
    const args: HookArgs = {...hookContext(collection), data: {slug}, operation: 'create', req: request({}, ['website-events'])}
    await assert.rejects(async () => protectExistingWebsiteEvent(args), ValidationError)
  }
})
