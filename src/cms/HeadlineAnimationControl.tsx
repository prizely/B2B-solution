'use client'

import {createContext, useContext, useId} from 'react'
import type {HeadlineEffect} from '../content/reference/editing'

type Props = {
  value?: HeadlineEffect
  disabled: boolean
  zh: boolean
  empty: boolean
  onChange: (effect?: HeadlineEffect) => void
}

export const HeadlinePreviewContext = createContext<((effect?: HeadlineEffect) => void) | undefined>(undefined)

const options = [
  {value: '', en: 'No effect', zh: '無特效'},
  {value: 'typing', en: 'Typing', zh: '逐字顯示'},
  {value: 'fade', en: 'Fade in', zh: '淡入'},
  {value: 'rise', en: 'Rise in', zh: '向上浮現'},
] as const

export function HeadlineAnimationControl({value, disabled, zh, empty, onChange}: Props) {
  const id = useId()
  const onPreview = useContext(HeadlinePreviewContext)
  return <div className="headline-animation-control">
    <label htmlFor={id}>{zh ? '主標題特效' : 'Headline effect'}</label>
    <select id={id} value={value ?? ''} disabled={disabled} onChange={event => {
      const option = options.find(item => item.value === event.currentTarget.value)
      if (!option) return
      const effect = option.value || undefined
      onChange(effect)
      onPreview?.(effect)
    }}>
      {options.map(option => <option value={option.value} key={option.value}>{zh ? option.zh : option.en}</option>)}
    </select>
    {onPreview && <button type="button" disabled={!value} onClick={() => onPreview(value)}>
      {zh ? '重播特效' : 'Replay effect'}
    </button>}
    {value && onPreview && empty && <small>{zh ? '畫布會用「主標題」示範。輸入文字即可預覽自己的標題。'
      : 'The canvas uses “Headline” as a sample. Enter your own headline to try it here.'}</small>}
    {value && <small className="headline-motion-preference">{zh ? '裝置已開啟減少動態效果，標題會直接顯示。'
      : 'Your device uses reduced motion, so the full headline appears immediately.'}</small>}
  </div>
}
