import assert from 'node:assert/strict'
import {config as loadEnv} from 'dotenv'
import {parseHTML} from 'linkedom'
import sharp from 'sharp'

// Exercise the same HTTP endpoints as the editor, against the local review site.
loadEnv({path: '.env.local', quiet: true})
const base = 'http://127.0.0.1:3000'
const db = new URL(process.env.DATABASE_URL || '')
assert.ok(process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1'].includes(db.hostname))
assert.ok(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD, 'Local dashboard credentials are required.')
const slug = 'verify-event-' + crypto.randomUUID()
const submissionId = crypto.randomUUID()
const locales = ['zh-Hant', 'en'] as const
const copy = {
  en: {title: 'Robotics open day', summary: 'Meet the student teams.', body: 'Build a classroom robot.', photoAlt: 'Students building robots'},
  'zh-Hant': {title: '機械人開放日', summary: '認識學生團隊。', body: '一起製作課室機械人。', photoAlt: '學生製作機械人'},
}
let adminCookie = ''
let eventId: number | undefined
let mediaId: number | undefined

function request(path: string, method = 'GET', body?: unknown, cookie = '') {
  return fetch(base + path, {
    method, redirect: 'manual',
    headers: {origin: base, ...(cookie && {cookie}), ...(body === undefined ? {} : {'Content-Type': 'application/json'})},
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

function requireSuccess(response: Response, label: string) {
  assert.ok(response.ok, label + ' returned HTTP ' + response.status)
}

async function readPage(path: string, cookie = '') {
  const response = await request(path, 'GET', undefined, cookie)
  requireSuccess(response, path)
  return parseHTML(await response.text()).document
}

function responseCookies(response: Response) {
  return response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')
}

try {
  const login = await request('/api/users/login', 'POST', {email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD})
  requireSuccess(login, 'Local CMS login')
  adminCookie = responseCookies(login)
  assert.ok(adminCookie, 'Login did not set a session cookie.')
  const photo = await sharp({create: {width: 640, height: 400, channels: 3, background: '#117878'}}).png().toBuffer()
  const media = new FormData()
  media.append('file', new Blob([new Uint8Array(photo)], {type: 'image/png'}), slug + '.png')
  media.append('_payload', JSON.stringify({alt: 'Verification photo'}))
  const upload = await fetch(base + '/api/media', {method: 'POST', headers: {cookie: adminCookie, origin: base}, body: media})
  requireSuccess(upload, 'Upload event photo')
  mediaId = (await upload.json()).doc.id
  const create = await request('/api/website-events?locale=zh-Hant&draft=true', 'POST', {
    slug, date: '2030-04-16T00:00:00.000Z', photo: mediaId, ...copy['zh-Hant'], _status: 'draft',
  }, adminCookie)
  requireSuccess(create, 'Create event draft')
  eventId = (await create.json()).doc.id
  const event = '/api/website-events/' + eventId
  const premature = await request(event + '?locale=zh-Hant', 'PATCH', {_status: 'published'}, adminCookie)
  assert.ok([400, 422].includes(premature.status), 'Publication requires English and Chinese.')
  const translated = await request(event + '?locale=en&draft=true', 'PATCH', {...copy.en, _status: 'draft'}, adminCookie)
  requireSuccess(translated, 'Save translated draft')
  assert.equal((await request('/en/events/' + slug)).status, 404)
  assert.equal((await readPage('/en/events')).querySelector('a[href="/en/events/' + slug + '"]'), null)

  const previewPath = '/api/preview?collection=website-events&id=' + eventId + '&locale=en'
  assert.equal((await request(previewPath)).status, 401)
  const preview = await request(previewPath, 'GET', undefined, adminCookie)
  assert.equal(new URL(preview.headers.get('location') || '', base).pathname, '/en/events/' + slug)
  const bypass = responseCookies(preview)
  assert.ok(bypass)
  const draftCookie = adminCookie + '; ' + bypass
  const draftPage = await readPage('/en/events/' + slug, draftCookie)
  assert.ok(draftPage.title.includes(copy.en.title))
  const exit = draftPage.querySelector('a[href*="/api/preview/exit"]')?.getAttribute('href')
  assert.ok(exit)
  const exitResponse = await request(exit, 'GET', undefined, draftCookie)
  assert.equal(new URL(exitResponse.headers.get('location') || '', base).pathname, '/en/events/' + slug)

  const simulated = await request('/api/contact', 'POST', {
    submissionId, name: 'Preview form check', organisation: 'Local check', email: 'preview@example.invalid',
    message: 'Draft simulation only', consent: true, source: '/en/events/' + slug, locale: 'en',
  }, draftCookie)
  requireSuccess(simulated, 'Preview form simulation')
  assert.equal((await simulated.json()).preview, true)
  const inquiryQuery = await request('/api/inquiries?where[submissionId][equals]=' + submissionId, 'GET', undefined, adminCookie)
  requireSuccess(inquiryQuery, 'Check preview side effects')
  assert.equal((await inquiryQuery.json()).totalDocs, 0)
  console.log('PASS: bilingual drafts, access, preview URL, exit and simulated enquiry')

  requireSuccess(await request(event + '?locale=en', 'PATCH', {_status: 'published'}, adminCookie), 'Publish event')
  for (const locale of locales) {
    const path = '/' + locale + '/events/' + slug
    const listing = await readPage('/' + locale + '/events')
    assert.ok(listing.querySelector('a[href="' + path + '"]'), 'Missing published event card in ' + locale)
    const detail = await readPage(path)
    assert.ok(detail.title.includes(copy[locale].title))
    assert.ok(detail.querySelector('img[alt="' + copy[locale].photoAlt + '"]'), 'Missing localized event photo')
    for (const element of detail.querySelectorAll('script,style')) element.remove()
    assert.ok(detail.body.textContent?.includes(copy[locale].body))
  }
  const sitemap = await (await request('/sitemap.xml')).text()
  assert.ok(locales.every(locale => sitemap.includes('/' + locale + '/events/' + slug)))
  requireSuccess(await request(event + '?locale=en&draft=true', 'PATCH', {title: 'Unpublished change', _status: 'draft'}, adminCookie), 'Edit published event as draft')
  assert.ok((await readPage('/en/events/' + slug)).title.includes(copy.en.title), 'A newer draft must preserve the published version')
  requireSuccess(await request(event + '?locale=en', 'PATCH', {_status: 'draft'}, adminCookie), 'Unpublish event')
  assert.equal((await request('/en/events/' + slug)).status, 404)
  assert.equal((await readPage('/en/events')).querySelector('a[href="/en/events/' + slug + '"]'), null)
  console.log('PASS: published photo, detail and listing in both locales, sitemap, draft isolation and unpublish')
} finally {
  if (eventId) requireSuccess(await request('/api/website-events/' + eventId, 'DELETE', undefined, adminCookie), 'Remove temporary event')
  if (mediaId) requireSuccess(await request('/api/media/' + mediaId, 'DELETE', undefined, adminCookie), 'Remove temporary photo')
}
