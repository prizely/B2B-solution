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
import {isHeadlineEffect, type HeadlineEffect} from '@/content/reference/editing'
import {ContactForm} from './Site'
import {HeadlinePreviewReplay, HeadlinePreviewSample} from './HeadlinePreviewReplay'

type RuntimeWindow=Window&{initializeReference?:(root:HTMLElement)=>()=>void}
const loaded=new Map<string,Promise<void>>()
function loadScript(src:string){
  if(!loaded.has(src))loaded.set(src,new Promise((resolve,reject)=>{const tag=document.createElement('script');tag.src=src;tag.onload=()=>resolve();tag.onerror=()=>{loaded.delete(src);reject(new Error(`Unable to load ${src}`))};document.head.appendChild(tag)}))
  return loaded.get(src)!
}
export function ReferenceSite({page,contact,settings,locale,demo,preview}:{page:ContentPage;contact?:ContentPage;settings:Settings;locale:Locale;demo:boolean;preview:boolean}){
  const root=useRef<HTMLDivElement>(null)
  const [forms,setForms]=useState<Element[]>([])
  const [effectPreview,setEffectPreview]=useState<{replay: () => void} | {sample: HeadlineEffect} | null>(null)
  const [failed,setFailed]=useState(false)
  const markup=useMemo(()=>{
    return {__html:safeReferenceMarkup(renderReferenceMarkup(page,settings,locale,contact,preview))}
  },[page,settings,locale,contact,preview])
  const sections = [...page.sections, ...(contact?.sections || [])]
  const styles=[...new Set(sections.flatMap(section=>section.items.map(item=>item.href).filter((value):value is string=>Boolean(value?.startsWith('/reference/assets/')&&value.endsWith('.css')))))]
  useEffect(() => {
    let active = true
    let stop: (() => void) | undefined
    async function startHeadline() {
      const heading = page.slug === 'home' ? root.current?.querySelector<HTMLElement>('h1[data-headline-effect]') : null
      const effect = heading?.dataset.headlineEffect
      if (!heading || !isHeadlineEffect(effect)) { setEffectPreview(null); return }
      if (!heading.querySelector('.headline-type-source')?.textContent?.trim()) {
        setEffectPreview(preview ? {sample: effect} : null)
        return
      }
      const {playHeadlineEffect} = await import('./playHeadlineEffect')
      if (!active) return
      stop = playHeadlineEffect(heading, effect, locale, true)
      setEffectPreview(preview ? {replay: () => {
        if (!active) return
        stop?.()
        heading.scrollIntoView({behavior: 'instant', block: 'center'})
        stop = playHeadlineEffect(heading, effect, locale)
      }} : null)
    }
    void startHeadline().catch(() => { if (active) setEffectPreview(null) })
    return () => { active = false; stop?.() }
  }, [markup, page.slug, locale, preview])
  useEffect(()=>{
    let cancelled=false,cleanup:(()=>void)|undefined
    async function start(){
      if(root.current) {
        setForms([...root.current.querySelectorAll('[data-inquiry-slot]')])
      }
      try{
        await loadScript(referenceScripts.jquery)
        await loadScript(referenceScripts.slick)
        await loadScript('/reference/runtime.js')
        if(cancelled||!root.current)return
        cleanup=(window as RuntimeWindow).initializeReference?.(root.current)
      }catch{if(!cancelled)setFailed(true)}
    }
    void start()
    return()=>{cancelled=true;cleanup?.()}
  },[markup,page.slug])
  return <>
    {styles.map(href=><link key={href} rel="stylesheet" href={href}/>)}
    <link rel="stylesheet" href="/reference/integration.css"/>
    {preview&&<div className="preview-banner"><span>{settings.ui.preview}</span>
      {effectPreview && ('sample' in effectPreview
        ? <HeadlinePreviewSample locale={locale} effect={effectPreview.sample} />
        : <HeadlinePreviewReplay locale={locale} onReplay={effectPreview.replay} />)}
      <a href={`/api/preview/exit?locale=${locale}&path=${encodeURIComponent(referencePath(page))}`}>{settings.ui.exitPreview}</a></div>}
    <div ref={root} className={`reference-site js ${settings.ui.referenceHeader?.includes('starter-header')?'starter-site':''} ${failed?'reference-fallback':''}`} dangerouslySetInnerHTML={markup}/>
    {forms.map((target,i)=>createPortal(<ContactForm sectionHeading={target.closest('#contact')?.querySelector('.starter-heading')?.textContent?.trim()} ui={settings.ui} locale={locale} demo={demo} source={`/${locale}/${page.slug==='home'?'':page.slug.replaceAll('--','/')}`} privacyHref={`/${locale}/privacy`}/>,target,`${page.id}-${i}`))}
  </>
}
