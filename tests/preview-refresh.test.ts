import {test} from 'node:test'
import assert from 'node:assert/strict'
import {subscribeToSavedPreview} from '../src/components/saved-preview'

function preview(popup = false) {
  const posted: {message: unknown; origin: string}[] = []
  const editor = {postMessage: (message: unknown, origin: string) => posted.push({message, origin})}
  const listeners = new Set<(event: MessageEvent<unknown>) => void>()
  const previewWindow = {
    location: {origin: 'https://website.example'},
    parent: popup ? undefined : editor,
    opener: popup ? editor : null,
    addEventListener: (_type: string, listener: (event: MessageEvent<unknown>) => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: MessageEvent<unknown>) => void) => listeners.delete(listener),
  }
  if (popup) previewWindow.parent = previewWindow as never
  let refreshes = 0
  const stop = subscribeToSavedPreview(previewWindow as unknown as Window, () => refreshes++)
  return {
    editor, posted, stop,
    get refreshes() { return refreshes },
    get listenerCount() { return listeners.size },
    message(data: unknown, origin = previewWindow.location.origin, source: unknown = editor) {
      for (const listener of listeners) listener({data, origin, source} as MessageEvent<unknown>)
    },
  }
}

test('saved preview refreshes only from the same-origin embedding editor or popup opener', () => {
  for (const popup of [false, true]) {
    const h = preview(popup)
    assert.deepEqual(h.posted, [{message: {type: 'payload-live-preview', ready: true}, origin: 'https://website.example'}])
    h.message({type: 'payload-document-event'}, 'https://untrusted.example')
    h.message({type: 'payload-document-event'}, 'https://website.example', {})
    h.message({type: 'payload-live-preview', data: {title: 'Unsaved edit'}})
    h.message(null)
    h.message('payload-document-event')
    assert.equal(h.refreshes, 0)
    h.message({type: 'payload-document-event'})
    assert.equal(h.refreshes, 1)
    h.stop()
    assert.equal(h.listenerCount, 0)
    h.message({type: 'payload-document-event'})
    assert.equal(h.refreshes, 1)
  }
})

test('standalone preview has no editor listener or readiness message', () => {
  const previewWindow = {opener: null, parent: undefined as unknown}
  previewWindow.parent = previewWindow
  assert.doesNotThrow(() => subscribeToSavedPreview(previewWindow as Window, () => assert.fail('No editor is connected'))())
})
