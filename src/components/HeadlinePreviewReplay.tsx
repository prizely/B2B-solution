import {useEffect, useRef, useState} from 'react'
import type {Locale} from '../content/model'
import type {HeadlineEffect} from '../content/reference/editing'

export function HeadlinePreviewReplay({locale, onReplay}: {locale: Locale; onReplay: () => void}) {
  const english = locale === 'en'
  return <>
    <button type="button" className="headline-preview-replay" onClick={onReplay}>
      {english ? 'Replay effect' : '重播特效'}
    </button>
    <span className="headline-preview-reduced">
      {english ? 'Reduced motion is on' : '已啟用減少動態效果'}
    </span>
  </>
}

export function HeadlinePreviewSample({locale, effect}: {locale: Locale; effect: HeadlineEffect}) {
  const heading = useRef<HTMLElement>(null)
  const [play, setPlay] = useState(0)
  useEffect(() => {
    let mounted = true
    let stop: (() => void) | undefined
    void import('./playHeadlineEffect').then(({playHeadlineEffect}) => {
      if (mounted && heading.current) stop = playHeadlineEffect(heading.current, effect, locale)
    }, () => { /* The full sample text is already visible. */ })
    return () => { mounted = false; stop?.() }
  }, [effect, locale, play])
  return <>
    <div className="headline-preview-sample">
      <span>{locale === 'en' ? 'Sample text' : '示範文字'}</span>
      <strong ref={heading}><span className="headline-type-source">
        {locale === 'en' ? 'Your headline' : '你的主標題'}
      </span></strong>
    </div>
    <HeadlinePreviewReplay locale={locale} onReplay={() => setPlay(value => value + 1)} />
  </>
}
