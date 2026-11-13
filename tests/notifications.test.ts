import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {CollectionAfterChangeHook, CollectionBeforeChangeHook, PayloadRequest, TaskHandler} from 'payload'
import {TaskError} from '../node_modules/payload/dist/queues/errors/index.js'
import {handleTaskError} from '../node_modules/payload/dist/queues/errors/handleTaskError.js'
import {prepareInquiryNotification, queueCreatedInquiryNotification} from '../src/cms/inquiry-hooks'
import {notificationRetries, notifyInquiry} from '../src/cms/notifications'

type Inquiry = {
  id: number
  organisation: string
  notes: string
  notificationStatus: string
  notificationError: string | null
  retryNotification: boolean
}
type DBUpdate = {collection: string; where: {and: Record<string, Record<string, unknown>>[]}; options: {atomic: boolean}; data: Partial<Inquiry>; req: PayloadRequest}
type QueueArgs = {task: string; input: {inquiryId: string}; req: PayloadRequest}
const before = (args: Record<string, unknown>) => prepareInquiryNotification(args as Parameters<CollectionBeforeChangeHook>[0])
const after = (args: Record<string, unknown>) => queueCreatedInquiryNotification(args as Parameters<CollectionAfterChangeHook>[0])
const handler = notifyInquiry.handler as TaskHandler<{input: {inquiryId: string}; output: Record<string, never>}>

function harness(status = 'failed') {
  let record: Inquiry | null = {id: 7, organisation: 'Example school', notes: 'Original note', notificationStatus: status, notificationError: 'Previous delivery failed', retryNotification: false}
  const queued: QueueArgs[] = []
  const updates: DBUpdate[] = []
  const emails: {to: string; subject: string; text: string}[] = []
  let queueError = false
  let emailError: Error | undefined
  const req = {
    transactionID: 'inquiry-test-transaction',
    context: {},
    payload: {
      config: {jobs: {}},
      logger: {error: () => undefined},
      db: {updateOne: async (args: DBUpdate) => {
        assert.equal(args.req, req, 'claim/status write must share the request transaction')
        assert.equal(args.options.atomic, true)
        assert.equal(args.collection, 'inquiries')
        assert.ok(args.where.and.some(clause => String(clause.id?.equals) === '7'))
        updates.push(args)
        const condition = args.where.and.find(clause => clause.notificationStatus)?.notificationStatus
        if (!record || (condition?.equals && record.notificationStatus !== condition.equals) || (condition?.not_equals && record.notificationStatus === condition.not_equals)) return null
        record = {...record, ...args.data}
        return {...record}
      }},
      jobs: {queue: async (args: QueueArgs) => {
        assert.equal(args.req, req, 'job insert must share the inquiry transaction')
        assert.equal(args.task, 'notify-inquiry')
        assert.equal(args.input.inquiryId, '7')
        queued.push(args)
        if (queueError) throw new Error('Queue insertion failed')
        return {id: queued.length}
      }},
      findByID: async (args: {req: PayloadRequest}) => {
        assert.equal(args.req, req)
        return {...record}
      },
      sendEmail: async (args: {to: string; subject: string; text: string}) => {
        emails.push(args)
        if (emailError) throw emailError
        return {}
      },
    },
  } as unknown as PayloadRequest

  return {
    req, queued, updates, emails,
    get record() { return record },
    set record(value: Inquiry | null) { record = value },
    set queueError(value: boolean) { queueError = value },
    set emailError(value: Error | undefined) { emailError = value },
    async save(data: Record<string, unknown>, operation: 'create' | 'update' = 'update', originalDoc = record) {
      // Model Payload's enclosing transaction: hook errors roll back the
      // document, atomic claim, and queued job together.
      const snapshot = record && {...record}
      const jobCount = queued.length
      try {
        const prepared = await before({data: {...originalDoc, ...data}, originalDoc, operation, req})
        record = {...record, ...prepared} as Inquiry
        return await after({doc: record, previousDoc: originalDoc, operation, req}) as Inquiry
      } catch (error) {
        record = snapshot
        queued.length = jobCount
        throw error
      }
    },
    async run() {
      return handler({input: {inquiryId: '7'}, req} as Parameters<typeof handler>[0])
    },
    async fail(previousAttempts: number) {
      const taskStatus = previousAttempts === 0 ? null : {complete: false, input: {inquiryId: '7'}, output: {}, taskSlug: 'notify-inquiry', totalTried: previousAttempts}
      const job = {id: 1, input: {inquiryId: '7'}, taskStatus: {}, totalTried: previousAttempts}
      // Exercise installed Payload's error pipeline, including its onFail
      // ordering and actual hasError/totalTried retry decision.
      const error = new TaskError({executedAt: new Date(), input: job.input, job, retriesConfig: {attempts: notificationRetries}, taskConfig: notifyInquiry, taskID: 'notify-inquiry', taskSlug: 'notify-inquiry', taskStatus, workflowConfig: {slug: 'test', handler: async () => undefined}, message: 'SMTP failure'} as unknown as ConstructorParameters<typeof TaskError>[0])
      let jobUpdate: Record<string, unknown> = {}
      const result = await handleTaskError({error, req, silent: true, updateJob: async data => {jobUpdate = data; return job as never}})
      return {result, jobUpdate}
    },
  }
}

function smtpEnvironment() {
  const previous = {SMTP_HOST: process.env.SMTP_HOST, NOTIFICATION_EMAIL: process.env.NOTIFICATION_EMAIL}
  process.env.SMTP_HOST = 'unit-test-smtp.invalid'
  process.env.NOTIFICATION_EMAIL = 'notifications@example.invalid'
  return () => {
    for (const key of ['SMTP_HOST', 'NOTIFICATION_EMAIL'] as const) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
}

test('new inquiries start pending and queue once in the creating transaction', async () => {
  const h = harness()
  h.record = null
  const saved = await h.save({id: 7, organisation: 'Example school', notes: '', notificationStatus: 'sent', notificationError: 'forged', retryNotification: true}, 'create')
  assert.equal(saved.notificationStatus, 'pending')
  assert.equal(saved.notificationError, null)
  assert.equal(saved.retryNotification, false)
  assert.equal(h.queued.length, 1)
})

test('Payload retries the first three failures and marks only the fourth failure terminal', async () => {
  for (let previousAttempts = 0; previousAttempts <= notificationRetries; previousAttempts++) {
    const h = harness('pending')
    const {result, jobUpdate} = await h.fail(previousAttempts)
    const terminal = previousAttempts === notificationRetries
    assert.equal(h.record?.notificationStatus, terminal ? 'failed' : 'retrying')
    assert.equal(result.hasFinalError, terminal)
    assert.equal(jobUpdate.hasError, terminal)
    assert.equal(jobUpdate.totalTried, previousAttempts + 1)
  }
})

test('manual retry resets failure, clears the checkbox and preserves notes', async () => {
  const h = harness()
  const saved = await h.save({retryNotification: true, notes: 'Followed up with school'})
  assert.equal(saved.notificationStatus, 'pending')
  assert.equal(saved.notificationError, null)
  assert.equal(saved.retryNotification, false)
  assert.equal(saved.notes, 'Followed up with school')
  assert.equal(h.queued.length, 1)
  await h.save({notes: 'Another note'})
  assert.equal(h.queued.length, 1)
})

test('retry on sent, pending or retrying is a cleared no-op', async () => {
  for (const status of ['sent', 'pending', 'retrying']) {
    const h = harness(status)
    const saved = await h.save({retryNotification: true, notes: 'Keep this note', notificationStatus: 'failed', notificationError: 'forged'})
    assert.equal(saved.notificationStatus, status)
    assert.equal(saved.notificationError, 'Previous delivery failed')
    assert.equal(saved.retryNotification, false)
    assert.equal(saved.notes, 'Keep this note')
    assert.equal(h.queued.length, 0)
    assert.equal(h.updates.length, 0)
  }
})

test('two stale failed saves can claim only one queued retry', async () => {
  const h = harness()
  const originalDoc = {...h.record}
  const results = await Promise.all([1, 2].map(() => before({data: {...originalDoc, retryNotification: true}, originalDoc, operation: 'update', req: h.req})))
  assert.equal(h.record?.notificationStatus, 'pending')
  assert.equal(h.queued.length, 1)
  for (const data of results) {
    assert.equal(data.retryNotification, false)
    assert.equal('notificationStatus' in data, false)
    assert.equal('notificationError' in data, false)
  }
})

test('saving stale notes cannot overwrite a successful worker update', async () => {
  const h = harness()
  const stale = {...h.record}
  h.record = {...h.record!, notificationStatus: 'sent', notificationError: null}
  const saved = await h.save({notes: 'Retain my note'}, 'update', stale as Inquiry)
  assert.equal(saved.notificationStatus, 'sent')
  assert.equal(saved.notificationError, null)
  assert.equal(saved.notes, 'Retain my note')
  assert.equal(h.queued.length, 0)
})

test('queue failure rolls back the retry claim and the notes save', async () => {
  const h = harness()
  const original = {...h.record}
  h.queueError = true
  await assert.rejects(h.save({retryNotification: true, notes: 'Must roll back'}), /Queue insertion failed/)
  assert.deepEqual(h.record, original)
  assert.equal(h.queued.length, 0)
})

test('queue failure also rolls back a newly created inquiry', async () => {
  const h = harness()
  h.record = null
  h.queueError = true
  await assert.rejects(h.save({id: 7}, 'create'), /Queue insertion failed/)
  assert.equal(h.record, null)
  assert.equal(h.queued.length, 0)
})

test('sent tasks skip email and late failure callbacks cannot replace sent', async () => {
  const h = harness('sent')
  h.record = {...h.record!, retryNotification: true}
  await h.run()
  await h.fail(notificationRetries)
  assert.equal(h.emails.length, 0)
  assert.equal(h.record?.notificationStatus, 'sent')
  assert.equal(h.record?.retryNotification, false)
})

test('missing SMTP is visible and never claims email was sent', async () => {
  const restore = smtpEnvironment()
  try {
    delete process.env.SMTP_HOST
    const h = harness('pending')
    await assert.rejects(h.run(), /not configured/)
    await h.fail(0)
    assert.equal(h.record?.notificationStatus, 'retrying')
    assert.match(h.record?.notificationError || '', /SMTP_HOST and NOTIFICATION_EMAIL/)
    assert.equal(h.emails.length, 0)
  } finally { restore() }
})

test('SMTP failures store a safe message and exhausted failures stay failed', async () => {
  const restore = smtpEnvironment()
  try {
    const h = harness('retrying')
    h.emailError = new Error('Authentication failed for password=private-smtp-secret')
    await assert.rejects(h.run(), /Authentication failed/)
    await h.fail(notificationRetries)
    assert.equal(h.record?.notificationStatus, 'failed')
    assert.equal(h.record?.notificationError, 'Email delivery failed. Check SMTP settings and the notification job log.')
    assert.doesNotMatch(h.record?.notificationError || '', /private-smtp-secret/)
  } finally { restore() }
})

test('successful delivery marks sent, clears failure detail and keeps notes', async () => {
  const restore = smtpEnvironment()
  try {
    const h = harness('pending')
    await h.run()
    assert.equal(h.emails.length, 1)
    assert.equal(h.emails[0].to, 'notifications@example.invalid')
    assert.match(h.emails[0].text, /Example school/)
    assert.match(h.emails[0].text, /\/admin\/collections\/inquiries\/7/)
    assert.equal(h.record?.notificationStatus, 'sent')
    assert.equal(h.record?.notificationError, null)
    assert.equal(h.record?.retryNotification, false)
    assert.equal(h.record?.notes, 'Original note')
  } finally { restore() }
})
