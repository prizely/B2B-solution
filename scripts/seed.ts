import {getPayload} from 'payload'
import config from '../src/payload.config'
import {closePayload} from './close-payload'
import {seedMissing} from './starter-content'

const payload = await getPayload({config})
const transactionID = await payload.db.beginTransaction()
if (transactionID == null) throw new Error('Seeding requires a database transaction.')
const req = {transactionID}
try {
  if (!(await payload.count({collection: 'users', overrideAccess: true, req})).totalDocs) {
    const {ADMIN_EMAIL: email, ADMIN_PASSWORD: password} = process.env
    if (!email || !password) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD before first setup.')
    await payload.create({collection: 'users', data: {email, password}, overrideAccess: true, req})
    console.log('Initial administrator created.')
  }
  const publish = !process.argv.includes('--draft')
  const count = await seedMissing(payload, publish, req)
  await payload.db.commitTransaction(transactionID)
  console.log(`Created ${count} new bilingual starter records as ${publish ? 'published pages/settings' : 'drafts'}.`)
} catch (error) {
  await payload.db.rollbackTransaction(transactionID)
  throw error
} finally {
  await closePayload(payload)
}
process.exit(0)
