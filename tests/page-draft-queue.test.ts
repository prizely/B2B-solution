import assert from 'node:assert/strict'
import test from 'node:test'
import {createPageDraftQueue} from '../src/cms/page-draft-queue'

test('opening a saved page does not write; a changed page autosaves after idle', async () => {
  let writes = 0
  const queue = createPageDraftQueue(async () => { writes++; return true }, 5)
  queue.observe('initial', false)
  assert.equal(await queue.flush(), true)
  assert.equal(writes, 0)
  queue.observe('changed', true)
  queue.observe('more changes', true)
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(writes, 1)
  assert.equal(queue.getState(), 'saved')
})

test('preview, publish and navigation await changes typed during the outstanding save', async () => {
  const responses: Array<(ok: boolean) => void> = []
  const queue = createPageDraftQueue(() => new Promise(resolve => responses.push(resolve)))
  queue.observe('first', true)
  const waiting = queue.flush()
  queue.observe('second', true)
  assert.equal(queue.flush(), waiting)
  assert.equal(responses.length, 1)
  responses[0](true)
  await Promise.resolve()
  assert.equal(responses.length, 2)
  assert.equal(queue.hasUnsaved(), true)
  responses[1](true)
  assert.equal(await waiting, true)
  assert.equal(queue.hasUnsaved(), false)
})

test('a failed draft blocks the action and keeps the latest edits available for retry', async () => {
  let online = false
  const queue = createPageDraftQueue(async () => online)
  queue.observe('still in the editor', true)
  assert.equal(await queue.flush(), false)
  assert.equal(queue.getState(), 'error')
  assert.equal(queue.hasUnsaved(), true)
  queue.observe('still in the editor', true)
  assert.equal(queue.getState(), 'error')
  online = true
  assert.equal(await queue.flush(), true)
  assert.equal(queue.getState(), 'saved')
})

test('undoing every unsent change keeps the originally loaded document clean', async () => {
  let writes = 0
  const queue = createPageDraftQueue(async () => { writes++; return true }, 5)
  queue.observe('published', false)
  for (const modified of [false, true]) {
    queue.observe('edited', true)
    queue.observe('more edits', true)
    assert.equal(queue.getSavedSignature(), 'published')
    queue.observe('published', modified)
    assert.equal(queue.getState(), 'saved')
    assert.equal(queue.hasUnsaved(), false)
    assert.equal(await queue.flush(), true)
  }
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(writes, 0)
})

test('Undo during and after a write saves the restored content in order', async () => {
  const writes: string[] = []
  let current = 'original'
  let release!: () => void
  const first = new Promise<void>(resolve => { release = resolve })
  const queue = createPageDraftQueue(async () => {
    writes.push(current)
    if (writes.length === 1) await first
    return true
  })
  queue.observe(current, false)
  current = 'first edit'
  queue.observe(current, true)
  const pending = queue.flush()
  assert.equal(queue.getSavedSignature(), undefined)
  current = 'original'
  queue.observe(current, true)
  release()
  assert.equal(await pending, true)
  assert.deepEqual(writes, ['first edit', 'original'])
  current = 'second edit'
  queue.observe(current, true)
  assert.equal(await queue.flush(), true)
  assert.equal(queue.getSavedSignature(), 'second edit')
  current = 'original'
  queue.observe(current, true)
  assert.equal(await queue.flush(), true)
  assert.deepEqual(writes, ['first edit', 'original', 'second edit', 'original'])
})

test('a missing write acknowledgement prevents Undo from assuming the original value is still saved', async () => {
  let attempts = 0
  const queue = createPageDraftQueue(async () => { attempts++; return attempts > 1 })
  queue.observe('original', false)
  queue.observe('edited', true)
  assert.equal(await queue.flush(), false)
  assert.equal(queue.getSavedSignature(), undefined)
  queue.observe('original', false)
  assert.equal(queue.hasUnsaved(), true)
  assert.equal(await queue.flush(), true)
  assert.equal(queue.getSavedSignature(), 'original')
  assert.equal(attempts, 2)
})
