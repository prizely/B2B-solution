import {execFileSync} from 'node:child_process'
import {mkdir, stat} from 'node:fs/promises'
import path from 'node:path'
import {sql, type PostgresAdapter} from '@payloadcms/db-postgres'
import {config as loadEnv} from 'dotenv'
import {getPayload} from 'payload'
import {defaults} from '../src/content/fixtures'
import {collections} from '../src/content/model'
import hashes from './original-sample-fingerprints.json'
import {closePayload} from './close-payload'
import {sampleFingerprint} from './sample-fingerprint'
import {seedMissing, writeStarter} from './starter-content'

loadEnv({path: '.env.local', quiet: true})
const database = new URL(process.env.DATABASE_URL || '')
if (process.env.NODE_ENV === 'production' || !['postgresql:', 'postgres:'].includes(database.protocol)
  || !['127.0.0.1', 'localhost', '[::1]'].includes(database.hostname)) {
  throw new Error('Template conversion requires a local development database.')
}
process.env.PAYLOAD_DB_PUSH = 'false'
const {default: config} = await import('../src/payload.config')
const apply = process.argv.includes('--apply')
const rehearse = process.argv.includes('--rehearse')
if (apply && rehearse) throw new Error('Select either --rehearse or --apply.')
// Recognize known shipped fixtures and the samples created during the reverted
// styling update. Both saved translations and latest drafts must still match.
const originals = new Set(hashes)
const starterSlugs = new Set(defaults.en.pages.map(page => page.slug))
const targets = ['site-settings', 'pages', ...collections, 'categories'] as const
const payload = await getPayload({config})
const adapter = payload.db as Pick<PostgresAdapter, 'sessions' | 'execute' | 'beginTransaction' | 'commitTransaction' | 'rollbackTransaction'>
const transactionID = await adapter.beginTransaction()
if (transactionID == null) throw new Error('Template conversion requires a transaction.')
const req = {transactionID}

async function backupDatabase() {
  const pgBin = process.env.POSTGRES_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '')
  const env = {...process.env, PGDATABASE: decodeURIComponent(database.pathname.slice(1)), PGHOST: database.hostname,
    PGPORT: database.port || '5432', PGUSER: decodeURIComponent(database.username), PGPASSWORD: decodeURIComponent(database.password)}
  await mkdir('.local/backups', {recursive: true})
  const filename = path.resolve('.local/backups', `before-blank-template-${Date.now()}.dump`)
  execFileSync(path.join(pgBin, 'pg_dump'), ['--no-password', '--lock-wait-timeout=15s', '-Fc', '-f', filename], {env, stdio: 'inherit'})
  if (!(await stat(filename)).size) throw new Error('The database backup is empty.')
  // Decode every archived item to confirm it can be read before changing any rows.
  execFileSync(path.join(pgBin, 'pg_restore'), ['--file', process.platform === 'win32' ? 'NUL' : '/dev/null', filename], {env, stdio: 'inherit'})
  console.log('Validated backup:', filename)
}

const replace: {collection: 'pages' | 'site-settings'; id: number; slug: string; publish: boolean}[] = []
const remove: {collection: Exclude<typeof targets[number], 'site-settings'>; id: number; slug: string}[] = []
try {
  // Prevent content writes during classification, backup and conversion.
  const tables = targets.flatMap(c => c === 'categories' ? ['categories'] : [c.replaceAll('-', '_'), '_' + c.replaceAll('-', '_') + '_v'])
  tables.push('inquiries')
  await adapter.execute({db: adapter.sessions[transactionID].db,
    sql: sql`LOCK TABLE ${sql.join(tables.map(table => sql.identifier(table)), sql`, `)} IN SHARE ROW EXCLUSIVE MODE`})
  for (const collection of targets) {
    const options = {collection, depth: 0, overrideAccess: true, pagination: false, fallbackLocale: false} as const
    const zh = await payload.find({...options, locale: 'zh-Hant', req: {transactionID}})
    const en = await payload.find({...options, locale: 'en', req: {transactionID}})
    const draftZh = await payload.find({...options, locale: 'zh-Hant', draft: true, req: {transactionID}})
    const draftEn = await payload.find({...options, locale: 'en', draft: true, req: {transactionID}})
    const english = new Map(en.docs.map(doc => [doc.id, doc]))
    const chineseDrafts = new Map(draftZh.docs.map(doc => [doc.id, doc]))
    const englishDrafts = new Map(draftEn.docs.map(doc => [doc.id, doc]))
    let matches = 0
    for (const doc of zh.docs) {
      if (!originals.has(sampleFingerprint(collection, doc, english.get(doc.id))) ||
          !originals.has(sampleFingerprint(collection, chineseDrafts.get(doc.id), englishDrafts.get(doc.id)))) continue
      matches++
      const slug = 'slug' in doc ? String(doc.slug || '') : ''
      if (collection === 'site-settings' || (collection === 'pages' && starterSlugs.has(slug))) {
        replace.push({collection, id: doc.id, slug, publish: '_status' in doc && doc._status === 'published'})
      } else {
        remove.push({collection, id: doc.id, slug})
      }
    }
    console.log(`${collection}: ${matches} original samples, ${zh.docs.length - matches} other records retained.`)
  }
  console.log(`Matched ${replace.length} records to replace and ${remove.length} to remove, subject to relationship checks.`)
  if ((apply || rehearse) && (replace.length || remove.length)) {
    if (apply) await backupDatabase()
    for (const item of replace) await writeStarter(payload, item.collection, item.slug, item.id, item.publish, req)
    for (const {collection, id, slug} of remove) {
      if (collection === 'solutions') {
        const inquiries = await payload.count({collection: 'inquiries', where: {solution: {equals: id}}, req})
        if (inquiries.totalDocs || await hasEntryReference('related', id)) {
          console.log(`Retained referenced solution ${id}.`); continue
        }
      }
      if (collection === 'categories') {
        if (await hasEntryReference('category', slug)) continue
      }
      await payload.delete({collection, id, req, overrideAccess: true})
    }
    console.log(`Created ${await seedMissing(payload, true, req)} missing starter records.`)
    for (const item of replace) {
      for (const locale of ['en', 'zh-Hant'] as const) {
        const doc = await payload.findByID({collection:item.collection, id:item.id, locale, draft:!item.publish,
          depth:0, overrideAccess:true, fallbackLocale:false, req:{transactionID}})
        const expected = item.collection === 'site-settings' ? defaults[locale].settings.brand : defaults[locale].pages.find(p => p.slug === item.slug)?.title
        if (('title' in doc ? doc.title : doc.brand) !== expected) throw new Error('Saved starter translation did not match the fixture.')
      }
    }
  }
  if (rehearse) {
    await adapter.rollbackTransaction(transactionID)
    console.log('Rehearsal passed and rolled back.')
  } else await adapter.commitTransaction(transactionID)
} catch (error) {
  await adapter.rollbackTransaction(transactionID)
  throw error
} finally {
  await closePayload(payload)
}
process.exit(0)

async function hasEntryReference(field: 'related' | 'category', value: string | number) {
  for (const collection of collections) {
    const where = {[field]: {equals: value}}
    if ((await payload.count({collection, where, req})).totalDocs) return true
    if ((await payload.find({collection, where, req, draft: true, depth: 0, limit: 1, select: {slug: true}})).totalDocs) return true
  }
  return false
}
