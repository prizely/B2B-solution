'use client'

type Props = {checked: boolean; disabled: boolean; zh: boolean; onChange: (enabled: boolean) => void}

export function HeadlineAnimationControl({checked, disabled, zh, onChange}: Props) {
  return <label className="headline-animation-control">
    <input type="checkbox" checked={checked} disabled={disabled} onChange={event=>onChange(event.target.checked)}/>
    {zh ? '逐字顯示主標題' : 'Show the headline with a typing effect'}
  </label>
}
