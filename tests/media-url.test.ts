import assert from 'node:assert/strict'
import {test} from 'node:test'
import {selectedMediaURL} from '../src/cms/media-url'

test('media selection uses the persisted upload URL even when list columns omit it', async () => {
  const url = '/api/media/file/Partner%20workshop-2.webp'
  assert.equal(await selectedMediaURL({id: 12}, async id => {
    assert.equal(id, '12')
    return {url}
  }), url)
  assert.equal(await selectedMediaURL({url}, async () => assert.fail('Full upload documents need no lookup')), url)
})

test('missing uploads and unusable URLs cannot replace the current image', async () => {
  for (const url of [null, '', '//unknown.example/file.jpg', 'data:image/png;base64,test']) {
    await assert.rejects(selectedMediaURL({id: 15}, async () => ({url})), /usable file URL/)
  }
  await assert.rejects(selectedMediaURL({id: 15}, async () => {throw new Error('File removed')}), /File removed/)
})
