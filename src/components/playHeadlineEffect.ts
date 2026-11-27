import type {HeadlineEffect} from '../content/reference/editing'

// The one-shot typing effect is adapted from React Bits TextType by David Haz.
// https://github.com/DavidHDev/react-bits/tree/a30a9da9b40a91c5672fc8cd77785719e8e5b1e6/src/ts-default/TextAnimations/TextType
// See TextType.LICENSE.md.
export function playHeadlineEffect(
  heading: HTMLElement, effect: HeadlineEffect, locale: string, whenVisible = false, sampleText?: string,
): () => void {
  const view = heading.ownerDocument.defaultView
  const source = heading.querySelector<HTMLElement>(':scope > .headline-type-source, :scope > [data-canvas-slot]')
  const text = source?.textContent?.trim() ? source.textContent : sampleText
  if (!view || !source || !text || !view.matchMedia) return () => {}
  const motion = view.matchMedia('(prefers-reduced-motion: reduce)')
  if (motion.matches) return () => {}

  let frame = 0
  let overlay: HTMLSpanElement | undefined
  let observer: IntersectionObserver | undefined
  let animation: Animation | undefined
  let stopped = false

  const stop = () => {
    if (stopped) return
    stopped = true
    observer?.disconnect()
    view.cancelAnimationFrame(frame)
    animation?.cancel()
    overlay?.remove()
    motion.removeEventListener('change', motionChanged)
  }
  function motionChanged() {
    if (motion.matches) stop()
  }
  const start = () => {
    if (stopped) return
    observer?.disconnect()
    if (effect !== 'typing') {
      if (!heading.animate) return stop()
      const frames = effect === 'rise'
        ? [{opacity: 0, translate: '0 0.45em'}, {opacity: 1, translate: '0 0'}]
        : [{opacity: 0}, {opacity: 1}]
      animation = heading.animate(frames, {id: 'headline-' + effect, duration: 650, easing: 'ease-out'})
      animation.onfinish = stop
      return
    }
    if (typeof Intl.Segmenter !== 'function') return stop()
    const segments = new Intl.Segmenter(locale, {granularity: 'grapheme'}).segment(text)
    const boundaries = Array.from(segments, segment => segment.index)
    const duration = Math.min(1800, boundaries.length * 45)
    const visual = heading.ownerDocument.createElement('span')
    visual.className = 'headline-type-visual'
    visual.setAttribute('aria-hidden', 'true')
    visual.contentEditable = 'false'
    // A sibling keeps partial text outside the editable slot and the accessible name.
    source.after(visual)
    overlay = visual
    const startTime = view.performance.now()
    const advance = (now: number) => {
      if (stopped) return
      const progress = Math.max(0, now - startTime) / duration
      if (progress >= 1) return stop()
      visual.textContent = text.slice(0, boundaries[Math.floor(progress * boundaries.length)])
      frame = view.requestAnimationFrame(advance)
    }
    frame = view.requestAnimationFrame(advance)
  }
  motion.addEventListener('change', motionChanged)
  if (whenVisible && view.IntersectionObserver) {
    observer = new view.IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) start()
    }, {threshold: 0.1})
    observer.observe(heading)
  } else {
    start()
  }
  return stop
}
