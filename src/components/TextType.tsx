'use client'

import {useEffect, useRef, useState} from 'react'
import type {Locale} from '../content/model'

// One-shot adaptation of React Bits TextType by David Haz, pinned at a30a9da9.
// https://github.com/DavidHDev/react-bits/tree/a30a9da9b40a91c5672fc8cd77785719e8e5b1e6/src/ts-default/TextAnimations/TextType
// See TextType.LICENSE.md. The one-shot reveal uses a CSS caret.
export default function TextType({text, locale}: {text: string; locale: Locale}) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState<string | null>(null)
  useEffect(() => {
    const heading = anchor.current?.closest('h1')
    if (!heading || !text.trim() || !window.IntersectionObserver || !Intl.Segmenter) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches) return
    const segments = new Intl.Segmenter(locale, {granularity:'grapheme'}).segment(text)
    const boundaries = Array.from(segments, segment=>segment.index)
    const duration = Math.min(1800, boundaries.length * 45)
    let frame = 0
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry=>entry.isIntersecting)) return
      observer.disconnect()
      const start = performance.now()
      const advance = (now: number) => {
        const progress = Math.max(0, now - start) / duration
        if (progress >= 1) {
          setShown(null)
          return
        }
        const count = Math.floor(progress * boundaries.length)
        setShown(text.slice(0, boundaries[count]))
        frame = requestAnimationFrame(advance)
      }
      frame = requestAnimationFrame(advance)
    }, {threshold: 0.1})
    observer.observe(heading)
    function stop() {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
    function motionChanged() {
      if (motion.matches) {
        stop()
        setShown(null)
      }
    }
    motion.addEventListener('change', motionChanged)
    return () => {
      stop()
      motion.removeEventListener('change', motionChanged)
    }
  }, [text, locale])
  return <span ref={anchor} className={shown === null ? undefined : 'headline-type-active'}>{shown}</span>
}
