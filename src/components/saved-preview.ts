/** Payload's saved-document protocol; message data never becomes page content. */
export function subscribeToSavedPreview(previewWindow: Window, refresh: () => void) {
  const editorWindow: Window | null = previewWindow.parent !== previewWindow ? previewWindow.parent : previewWindow.opener
  if (!editorWindow) return () => {}

  const origin = previewWindow.location.origin
  const onMessage = (event: MessageEvent<unknown>) => {
    if (event.origin !== origin || event.source !== editorWindow) return
    if (!event.data || typeof event.data !== 'object' || !('type' in event.data)) return
    if (event.data.type === 'payload-document-event') refresh()
  }
  previewWindow.addEventListener('message', onMessage)
  // Payload waits for this handshake before emitting saved-document events.
  editorWindow.postMessage({type: 'payload-live-preview', ready: true}, origin)
  return () => previewWindow.removeEventListener('message', onMessage)
}
