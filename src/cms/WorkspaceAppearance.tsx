'use client'

import {useTheme, useTranslation} from '@payloadcms/ui'
import {useEffect, type ReactNode} from 'react'
import './workspace-appearance.css'

type Appearance = 'auto' | 'dark' | 'light'

function useAppearance() {
  const {autoMode, setTheme, theme} = useTheme()
  // The native Account control also passes "auto". Payload's current type
  // declaration lists only the two resolved themes.
  return {autoMode, theme, setAppearance: setTheme as (value: Appearance) => void}
}

export function FollowDeviceAppearance({children}: {children: ReactNode}) {
  const {autoMode, setAppearance} = useAppearance()
  useEffect(() => {
    if (!autoMode || !window.matchMedia) return
    const preference = window.matchMedia('(prefers-color-scheme: dark)')
    const followDevice = () => setAppearance('auto')
    preference.addEventListener('change', followDevice)
    return () => preference.removeEventListener('change', followDevice)
  }, [autoMode, setAppearance])
  return children
}

export function WorkspaceAppearance() {
  const {autoMode, theme, setAppearance} = useAppearance()
  const {t} = useTranslation()
  return <label className="workspace-appearance">
    <span>{t('general:adminTheme')}</span>
    <select aria-label={t('general:adminTheme')} value={autoMode ? 'auto' : theme}
      onChange={event => {
        const value = event.currentTarget.value
        if (value === 'auto' || value === 'dark' || value === 'light') setAppearance(value)
      }}>
      <option value="auto">{t('general:automatic')}</option>
      <option value="light">{t('general:light')}</option>
      <option value="dark">{t('general:dark')}</option>
    </select>
  </label>
}
