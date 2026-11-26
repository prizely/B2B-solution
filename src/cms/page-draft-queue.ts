export type DraftState = 'saved' | 'pending' | 'saving' | 'error'

/** Serialize native draft submissions so an older response cannot finish after a newer one. */
export function createPageDraftQueue(save: () => Promise<boolean>, delay = 1200) {
  let revision = 0
  let saved = 0
  let state: DraftState = 'saved'
  let signature: string | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<boolean> | undefined
  const listeners = new Set<() => void>()

  function setState(next: DraftState) {
    if (next === state) return
    state = next
    for (const notify of listeners) notify()
  }

  function clearTimer() {
    clearTimeout(timer)
    timer = undefined
  }

  async function drain() {
    while (saved < revision) {
      const writing = revision
      setState('saving')
      try {
        if (!await save()) {
          setState('error')
          return false
        }
      } catch {
        setState('error')
        return false
      }
      saved = writing
    }
    setState('saved')
    return true
  }

  function flush(): Promise<boolean> {
    clearTimer()
    if (!running && saved < revision) {
      running = drain().finally(() => { running = undefined })
    }
    return running ?? Promise.resolve(true)
  }

  return {
    setSave(current: () => Promise<boolean>) { save = current },
    observe(value: string, modified: boolean) {
      const changed = value !== signature
      signature = value
      if (changed && modified) {
        revision += 1
        if (!running) setState('pending')
        clearTimer()
      }
      if (!running && state === 'pending' && !timer) timer = setTimeout(() => { void flush() }, delay)
    },
    flush,
    hasUnsaved: () => saved < revision,
    getState: () => state,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => { listeners.delete(notify) }
    },
    clearTimer,
  }
}
