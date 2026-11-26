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
