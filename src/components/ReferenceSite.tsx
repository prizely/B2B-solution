'use client'
/* eslint-disable @next/next/no-css-tags -- React 19 stylesheet links preserve the CMS-selected reference cascade. */
/* The source markup is sanitized and its carousel runs in an isolated, stable DOM subtree. */
import {useEffect,useMemo,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import type {ContentPage,Locale,Settings} from '@/content/model'
import {safeReferenceMarkup} from '@/content/reference/sanitize'
import referenceScripts from '@/content/reference/scripts.json'
import {renderReferenceMarkup} from '@/content/reference/render'
import {referencePath} from '@/content/reference/routes'
import {ContactForm} from './Site'

type RuntimeWindow=Window&{initializeReference?:(root:HTMLElement)=>()=>void}
const loaded=new Map<string,Promise<void>>()
function loadScript(src:string){
  if(!loaded.has(src))loaded.set(src,new Promise((resolve,reject)=>{const tag=document.createElement('script');tag.src=src;tag.onload=()=>resolve();tag.onerror=()=>{loaded.delete(src);reject(new Error(`Unable to load ${src}`))};document.head.appendChild(tag)}))
  return loaded.get(src)!
}
export function ReferenceSite({page,settings,locale,demo,preview}:{page:ContentPage;settings:Settings;locale:Locale;demo:boolean;preview:boolean}){
  const root=useRef<HTMLDivElement>(null)
  const [forms,setForms]=useState<Element[]>([])
  const [failed,setFailed]=useState(false)
  const markup=useMemo(()=>{
    return safeReferenceMarkup(renderReferenceMarkup(page,settings,locale))
  },[page,settings,locale])
  const styles=[...new Set(page.sections.flatMap(section=>section.items.map(item=>item.href).filter((value):value is string=>Boolean(value?.startsWith('/reference/assets/')&&value.endsWith('.css')))))]
  useEffect(()=>{
    let cancelled=false,cleanup:(()=>void)|undefined
    async function start(){
      try{
        await loadScript(referenceScripts.jquery)
        await loadScript(referenceScripts.slick)
        await loadScript('/reference/runtime.js')
        if(cancelled||!root.current)return
        cleanup=(window as RuntimeWindow).initializeReference?.(root.current)
        const targets=[...root.current.querySelectorAll('[data-inquiry-slot]')]
        setForms(targets)
      }catch{if(!cancelled)setFailed(true)}
    }
    void start()
    return()=>{cancelled=true;cleanup?.()}
  },[markup])
  return <>
    {styles.map(href=><link key={href} rel="stylesheet" href={href}/>)}
    <link rel="stylesheet" href="/reference/integration.css"/>
    {preview&&<div className="preview-banner"><span>{settings.ui.preview}</span><a href={`/api/preview/exit?locale=${locale}&path=${encodeURIComponent(referencePath(page))}`}>{settings.ui.exitPreview}</a></div>}
    <div ref={root} className={`reference-site js ${settings.ui.referenceHeader?.includes('starter-header')?'starter-site':''} ${failed?'reference-fallback':''}`} dangerouslySetInnerHTML={{__html:markup}}/>
    {forms.map((target,i)=>createPortal(<ContactForm ui={settings.ui} locale={locale} demo={demo} source={`/${locale}/${page.slug==='home'?'':page.slug.replaceAll('--','/')}`} privacyHref={`/${locale}/privacy`}/>,target,`${page.id}-${i}`))}
  </>
}
