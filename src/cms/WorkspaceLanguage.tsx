'use client'

import {useLocale, useTranslation} from '@payloadcms/ui'
import {usePathname, useSearchParams} from 'next/navigation'
import {useSyncExternalStore} from 'react'

const languages = [
  {code: 'en', name: 'English'},
  {code: 'zh-Hant', name: '繁體中文'},
] as const

function subscribeToHash(change: () => void) {
  window.addEventListener('hashchange', change)
  window.addEventListener('popstate', change)
  return () => {
    window.removeEventListener('hashchange', change)
    window.removeEventListener('popstate', change)
  }
}

export function WorkspaceLanguage() {
  const pathname = usePathname()
  const params = useSearchParams()
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash, () => '')
  const {i18n} = useTranslation()
  const interfaceLanguage = i18n.language === 'en' ? 'en' : 'zh-Hant'
  const contentLanguage = useLocale().code

  // A document navigation reloads the translated admin shell. The editor's
  // beforeunload guard runs before any preference or translation changes.
  return <form method="get" action={pathname + hash} className="workspace-language"
    aria-label={interfaceLanguage === 'en' ? 'Dashboard language' : '工作台語言'}>
    {Array.from(params.entries()).filter(([key]) => key !== 'workspaceLanguage').map(([key, value], index) =>
      <input key={index} type="hidden" name={key} value={value} />)}
    {languages.map(({code, name}) =>
      <button key={code} type="submit" name="workspaceLanguage" value={code} lang={code}
        aria-pressed={code === interfaceLanguage} disabled={code === interfaceLanguage && code === contentLanguage}>
        {name}
      </button>)}
  </form>
}
