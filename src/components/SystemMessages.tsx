'use client'
import Link from 'next/link'
import {createContext,useContext,useEffect,useState,type CSSProperties,type ReactNode} from 'react'
import {defaults} from '@/content/fixtures'
import {isLocale,storageKey,type Locale,type Settings} from '@/content/model'
import {parseTemplate} from '@/content/storage'
const Context=createContext({locale:'zh-Hant' as Locale,settings:defaults['zh-Hant'].settings})
export function SystemMessages({locale,settings,allowCustomizer,children}:{locale:Locale;settings:Settings;allowCustomizer:boolean;children:ReactNode}){
  const [value,setValue]=useState({locale,settings})
  useEffect(()=>{
    const update=()=>{if(!allowCustomizer||new URLSearchParams(location.search).get('template')!=='1')return;try{const raw=localStorage.getItem(storageKey);const saved=raw?parseTemplate(raw):null;setValue({locale,settings:saved?.[locale].settings||settings})}catch{/* Keep the published/fallback labels. */}}
    update();window.addEventListener('storage',update);return()=>window.removeEventListener('storage',update)
  },[allowCustomizer,locale,settings])
  return <Context value={value}>{children}</Context>
}
export function SystemPage({kind,retry}:{kind:'error'|'notFound';retry?:()=>void}){
  const {locale,settings}=useContext(Context)
  const fallback=defaults[locale].settings.ui
  const ui={...fallback,...settings.ui}
  const style={'--background':settings.background,'--primary':settings.primary} as CSSProperties
  return <main className="system-page" style={style}>{kind==='notFound'&&<span className="eyebrow">404</span>}<h1>{ui[kind]}</h1>{retry?<button className="button" onClick={retry}>{ui.retry} ↗</button>:<Link className="button" href={`/${isLocale(locale)?locale:'zh-Hant'}`}>{ui.home} ↗</Link>}</main>
}
