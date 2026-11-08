import type {ReactNode} from 'react'
import {headers} from 'next/headers'
import {SystemMessages} from '@/components/SystemMessages'
import {loadSettings} from '@/content/server'
import {defaults} from '@/content/fixtures'
import './styles.css'
export default async function Layout({children}:{children:ReactNode}){
  const locale=(await headers()).get('x-site-locale')==='en'?'en':'zh-Hant'
  const settings=await loadSettings(locale).catch(()=>defaults[locale].settings)
  return <html lang={locale} data-scroll-behavior="smooth"><body><SystemMessages key={locale} locale={locale} settings={settings} allowCustomizer={process.env.NODE_ENV!=='production'&&process.env.ENABLE_CUSTOMIZER==='true'}>{children}</SystemMessages></body></html>
}
