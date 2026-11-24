'use client'
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link'
import {usePathname,useSearchParams,useRouter} from 'next/navigation'
import {useEffect,useRef,useState,type CSSProperties,type FormEvent,type ReactNode} from 'react'
import {mediaUrl,storageKey,validHref,type Entry,type Locale,type Section,type SiteContent,type Item} from '@/content/model'
import {parseTemplate} from '@/content/storage'
import {ReferenceSite} from './ReferenceSite'
import {contactSectionHref,referencePage} from '@/content/reference/routes'
import {subscribeToSavedPreview} from './saved-preview'

export function Picture({url,alt='',className=''}:{url?:string;alt?:string;className?:string}) {
  const [failed,setFailed]=useState('')
  const src=mediaUrl(url)
  return <div className={`picture ${src&&failed!==src?'has-media':'is-empty'} ${className}`}>{src&&failed!==src&&<img key={src} src={src} alt={alt} onError={()=>setFailed(src)} loading={className.includes('hero-picture')?'eager':'lazy'}/>}</div>
}
function BrandImage({url,alt,name}:{url:string;alt:string;name:string}){
  const [failed,setFailed]=useState(''),src=mediaUrl(url)
  return src&&failed!==src?<img src={src} alt={alt||name} onError={()=>setFailed(src)}/>:<span className="brand-name">{name}</span>
}
function NavDropdown({label,active,children}:{label:string;active:boolean;children:ReactNode}) {
  return <details className="nav-dropdown" data-active={active||undefined}
    onMouseEnter={e=>{if(window.matchMedia('(hover: hover) and (min-width: 1201px)').matches)e.currentTarget.open=true}}
    onMouseLeave={e=>{if(window.matchMedia('(hover: hover) and (min-width: 1201px)').matches&&!e.currentTarget.contains(document.activeElement))e.currentTarget.open=false}}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}
    onClick={e=>{if((e.target as HTMLElement).closest('a'))e.currentTarget.open=false}}
    onKeyDown={e=>{if(e.key==='Escape'&&e.currentTarget.open){e.stopPropagation();e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus()}}}>
    <summary onClick={e=>{if(e.detail>0&&window.matchMedia('(hover: hover) and (min-width: 1201px)').matches){e.preventDefault();(e.currentTarget.parentElement as HTMLDetailsElement).open=true}}}>{label}<span aria-hidden="true">⌄</span></summary><div>{children}</div>
  </details>
}
export function Site({initial,locale,path,template,allowCustomizer=false,preview=false}:{initial:SiteContent;locale:Locale;path:string[];template:boolean;allowCustomizer?:boolean;preview?:boolean}) {
  const query=useSearchParams(),pathname=usePathname(),router=useRouter()
  const [customContent,setContent]=useState(initial),[menu,setMenu]=useState(false)
  const modal=useRef<HTMLDialogElement>(null)
  const customized=allowCustomizer&&query.get('template')==='1'
  const simulateEnquiry = template || customized || preview
  // Route refreshes retain client state, so server content must use fresh props.
  const content=customized?customContent:initial
  useEffect(()=>{
    // Only authenticated server-side draft requests enable this protocol.
    if(preview)return subscribeToSavedPreview(window,()=>router.refresh())
  },[preview,router])
  useEffect(()=>{
    if(!customized)return
    const update=()=>{try{const raw=localStorage.getItem(storageKey);const saved=raw?parseTemplate(raw):null;if(saved)setContent(saved[locale]);else setContent(initial)}catch{/* Keep server content when storage is unavailable. */}}
    update();window.addEventListener('storage',update);return()=>window.removeEventListener('storage',update)
  },[customized,locale,initial])
  useEffect(()=>{const observer=new IntersectionObserver(items=>items.forEach(item=>{if(item.isIntersecting){item.target.classList.add('visible');observer.unobserve(item.target)}}),{threshold:0.08});document.querySelectorAll('.reveal').forEach(el=>observer.observe(el));return()=>observer.disconnect()},[pathname,content])
  const s=content.settings,u={...s.ui,...Object.fromEntries(content.categories.map(c=>[c.slug,c.title]))}
  const href=(value:string)=>{
    if (!validHref(value)) return '#'
    if (!value.startsWith('/')) return value
    const destination = contactSectionHref(value)
    const [pathAndQuery, fragment] = destination.split('#', 2)
    const suffix = customized ? (pathAndQuery.includes('?') ? '&template=1' : '?template=1') : ''
    return `/${locale}${pathAndQuery==='/'?'':pathAndQuery}${suffix}${fragment ? '#'+fragment : ''}`
  }
  const link=(label:string,to:string,className='button')=><Link className={className} href={href(to)}>{label}<span aria-hidden="true">↗</span></Link>
  const pageKey=path[0]||'home',detailSlug=path[1]
  const page=content.pages.find(x=>x.slug===pageKey)
  const contactPage=pageKey==='about'?content.pages.find(p=>p.slug==='contact'):undefined
  const entries=pageKey in content&&Array.isArray(content[pageKey as keyof SiteContent])?content[pageKey as 'solutions']:[]
  const detail=detailSlug?entries.find(e=>e.slug===detailSlug):undefined
  useEffect(()=>{
    if(!customized)return
    document.title=[detail?.title||page?.title||s.ui.notFound,s.brand].filter(Boolean).join(' | ')
    const description=document.querySelector('meta[name="description"]')
    if(description)description.setAttribute('content',detail?.excerpt||page?.description||'')
  },[customized,detail?.title,detail?.excerpt,page?.title,page?.description,s.brand,s.ui.notFound])
  const aboutLinks=['about','milestones','careers'].map(slug=>content.pages.find(p=>p.slug===slug)).filter(Boolean)
  const visibleNav=s.nav.filter(item=>item.visible!==false)
  const hasAboutLink=visibleNav.some(item=>item.href==='/about')
  const nav=<>{visibleNav.filter(item=>!hasAboutLink||item.href!=='/contact').map(n=>n.href==='/about'||n.href==='/solutions'?<NavDropdown key={n.id} label={n.title} active={n.href===`/${pageKey}`||n.href==='/about'&&['milestones','careers'].includes(pageKey)}>{n.href==='/about'?aboutLinks.map(p=><Link key={p!.slug} href={href('/'+p!.slug)} onClick={()=>setMenu(false)}>{p!.title}</Link>):<><Link href={href('/solutions')} onClick={()=>setMenu(false)}>{u.allSolutions}</Link>{content.solutions.filter(x=>x.visible!==false).map(entry=><Link key={entry.id} href={href('/solutions/'+entry.slug)} onClick={()=>setMenu(false)}>{entry.title}</Link>)}</>}</NavDropdown>:<Link key={n.id} href={href(n.href||'/')} aria-current={(pageKey==='home'&&n.href==='/')||n.href===`/${pageKey}`?'page':undefined} onClick={()=>setMenu(false)}>{n.title}</Link>)}</>
  const other=locale==='en'?'zh-Hant':'en'
  const languages=<Link className="language" href={`/${other}/${path.join('/')}${query.toString()?'?'+query.toString():''}`} lang={other} hrefLang={other}>{locale==='en'?'繁中':'EN'}</Link>
  const style={'--background':/^#[0-9a-f]{6}$/i.test(s.background)?s.background:'#F8F5EE','--primary':/^#[0-9a-f]{6}$/i.test(s.primary)?s.primary:'#0F766E'} as CSSProperties
  const reference=referencePage(content,path)
  if(s.ui.referenceMode==='true'&&reference)return <ReferenceSite page={reference} contact={contactPage} settings={s} locale={locale} demo={simulateEnquiry} preview={preview}/>
  return <div className={`site site--${pageKey}`} style={style}>
    {preview&&<div className="preview-banner"><span>{u.preview}</span><a href={`/api/preview/exit?locale=${locale}&path=${encodeURIComponent(path.join('/'))}`}>{u.exitPreview}</a></div>}
    <header className="header"><div className="header-inner"><Link className="brand" href={href('/')} aria-label={s.brand}>{<BrandImage url={s.logoUrl} alt={s.logoAlt} name={s.brand}/>}<small>{s.tagline}</small></Link><nav className="desktop-nav" aria-label={u.menu}>{nav}</nav><div className="header-tools"><div className="header-social">{s.social.filter(x=>x.visible!==false&&x.href&&validHref(x.href)).map(x=><a key={x.id} href={x.href} aria-label={x.title} title={x.title}>{x.title.slice(0,1)}</a>)}</div>{languages}<button id="mobile-menu-toggle" className="mobile-toggle icon-button" aria-label={menu?u.close:u.menu} aria-expanded={menu} aria-controls="mobile-menu" onClick={()=>setMenu(!menu)}>{menu?'✕':'☰'}</button></div></div>{menu&&<nav id="mobile-menu" className="mobile-menu" aria-label={u.menu} onKeyDown={e=>{if(e.key==='Escape'){setMenu(false);document.getElementById('mobile-menu-toggle')?.focus()}}}>{nav}</nav>}</header>
    <main id="main">
      {detail?<article><div className="container breadcrumbs"><Link href={href('/'+pageKey)}>← {u.back}</Link><span>{page?.title}</span></div><div className="container detail-heading"><span className="eyebrow">{detail.category&&u[detail.category]||detail.category}</span><h1>{detail.title}</h1><p className="lead">{detail.excerpt}</p>{detail.date&&<time dateTime={detail.date}>{new Date(detail.date).toLocaleDateString(locale==='en'?'en-GB':'zh-HK',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'})}</time>}</div><div className="container"><Picture url={detail.imageUrl} alt={detail.imageAlt} className="detail-image"/><div className="article-body"><Paragraphs text={detail.body}/>{detail.features?.length>0&&<ul className="feature-list">{detail.features.filter(x=>x.visible!==false).map(x=><li key={x.id}><strong>{x.title}</strong>{x.body&&<p>{x.body}</p>}</li>)}</ul>}{pageKey==='solutions'&&<button className="button" onClick={()=>modal.current?.showModal()}>{u.inquire}<span aria-hidden="true">↗</span></button>}{pageKey==='careers'&&detail.applyEmail&&link(u.apply,`mailto:${detail.applyEmail}`)}</div>{pageKey==='events'&&<Gallery items={detail.gallery||[]} title={u.gallery} close={u.close} previous={u.previous} next={u.next}/>}</div>{detail.related?.length>0&&<section className="section container"><h2>{u.related}</h2><div className="cards">{content.solutions.filter(x=>detail.related.includes(String(x.id))).map(e=><Card key={e.id} entry={e} to={href('/solutions/'+e.slug)} more={u.learnMore} category={u[e.category]||e.category}/>)}</div></section>}</article>:<>
        {page?.sections.filter(x=>x.visible!==false).map((block,i)=><Block key={block.id} section={block} first={i===0} home={pageKey==='home'} ui={u} link={link}/>)}
        {['solutions','events','news','careers'].includes(pageKey)&&<Listing entries={entries} kind={pageKey} ui={u} href={href}/>}
        {pageKey==='milestones'&&<Timeline entries={content.milestones} ui={u}/>}
        {contactPage&&<section id="contact" className="container section contact-layout"><div>{contactPage.id!==page?.id&&contactPage.sections.filter(b=>b.visible!==false).map(b=><Block key={b.id} section={b} first={false} home={false} ui={u} link={link}/>)}<h2>{u.contact}</h2>{s.phone&&<p><a href={`tel:${s.phone}`}>{s.phone}</a></p>}{s.email&&<p><a href={`mailto:${s.email}`}>{s.email}</a></p>}{s.address&&<p>{s.address}</p>}{s.mapUrl&&link(s.address||u.contact,s.mapUrl,'text-link')}<div className="contact-decoration" aria-hidden="true"><span>＋</span><span>＋</span><span>＋</span></div></div><ContactForm ui={u} locale={locale} demo={simulateEnquiry} source={pathname} privacyHref={href('/privacy')}/></section>}
      </>}
    </main>
    <footer className="footer"><div className="container footer-main"><div><Link className="brand" href={href('/')}>{s.brand}</Link><p>{u.footerNote}</p></div><div className="footer-links">{link(u.contact,'/about#contact','text-link')}{link(u.privacy,'/privacy','text-link')}{s.social.filter(x=>x.visible!==false&&x.href).map(x=>link(x.title,x.href!,'text-link'))}</div></div><div className="container footer-bottom"><span>{s.copyright}</span><span>{s.tagline}</span></div></footer>
    <a className="floating-contact" href={s.whatsapp?`https://wa.me/${s.whatsapp.replace(/\D/g,'')}`:href('/about#contact')}>{u.contact}<span aria-hidden="true">↗</span></a><button className="back-top icon-button" aria-label={u.top} onClick={()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}>↑</button>
    <dialog ref={modal} className="modal" onClick={e=>{if(e.target===e.currentTarget)modal.current?.close()}}><button className="dialog-close icon-button" aria-label={u.close} onClick={()=>modal.current?.close()}>✕</button><ContactForm ui={u} locale={locale} demo={simulateEnquiry} source={pathname} solution={detail?.id} privacyHref={href('/privacy')}/></dialog>
  </div>
}
function Paragraphs({text}:{text?:string}){return <>{text?.split(/\n\n|\n/).filter(Boolean).map((p,i)=><p key={i}>{p}</p>)}</>}
function Block({section:b,first,home,ui,link}:{section:Section;first:boolean;home:boolean;ui:Record<string,string>;link:(label:string,to:string,className?:string)=>ReactNode}){
  if(b.kind==='hero')return <Hero section={b} ui={ui} link={link}/>
  const Title=first?'h1':'h2'
  if(b.kind==='stats')return <section className="stats-band reveal"><div className="section-heading"><h2>{b.title}</h2></div><div className="container"><div className="stats">{b.items.filter(x=>x.visible!==false).map(x=><div key={x.id}><Picture url={x.imageUrl} alt={x.imageAlt} className="stat-picture"/>{x.value&&x.value!=='—'&&<strong>{x.value}</strong>}<span>{x.title}</span></div>)}</div></div></section>
  if(b.kind==='partners')return <Partners section={b} ui={ui}/>
  if(b.kind==='faq')return <section className="section container reveal"><h2>{b.title}</h2><div className="faqs">{b.items.filter(x=>x.visible!==false).map(x=><details key={x.id}><summary>{x.title}</summary><Paragraphs text={x.body}/></details>)}</div></section>
  if(b.kind==='team')return <section className="section container reveal"><h2>{b.title}</h2><div className="cards">{b.items.filter(x=>x.visible!==false).map(x=><div key={x.id}><Picture url={x.imageUrl} alt={x.imageAlt}/><h3>{x.title}</h3><Paragraphs text={x.body}/></div>)}</div></section>
  return <section className={`section container split reveal ${b.reverse?'reverse':''} ${first?'page-hero':''} ${home&&b.reverse&&b.items.length?'home-solutions':''}`}><Picture url={b.imageUrl} alt={b.imageAlt}/><div className="split-copy"><span className="eyebrow">{b.eyebrow}</span><Title>{b.title}</Title><Paragraphs text={b.body}/>{b.items?.length>0&&<ul className="feature-list">{b.items.filter(x=>x.visible!==false).map(x=><li key={x.id}>{x.title}</li>)}</ul>}{b.ctaLabel&&b.ctaHref&&link(b.ctaLabel,b.ctaHref,b.reverse?'button':'text-link')}</div></section>
}
function Partners({section:b,ui}:{section:Section;ui:Record<string,string>}) {
  const rail=useRef<HTMLDivElement>(null),[position,setPosition]=useState(0)
  const items=b.items.filter(x=>x.visible!==false),count=Math.ceil(items.length/4)
  return <section className="section partners reveal">
    {b.eyebrow&&<span className="eyebrow">{b.eyebrow}</span>}
    <div className="section-heading"><h2>{b.title}</h2></div>
    <div className="container"><div className="partner-pages" ref={rail} onScroll={e=>{const el=e.currentTarget;setPosition(Math.round(el.scrollLeft/Math.max(el.clientWidth,1)))}}>
      {Array.from({length:count},(_,i)=><div className="partner-page" key={i}><div className="partner-grid">{items.slice(i*4,i*4+4).map(x=><div key={x.id}>{x.href&&validHref(x.href)?<a href={x.href} aria-label={x.title||ui.partners}><Picture url={x.imageUrl} alt={x.imageAlt||x.title}/></a>:<Picture url={x.imageUrl} alt={x.imageAlt||x.title}/>}</div>)}</div></div>)}
    </div>{count>1&&<div className="partner-pagination dots">{Array.from({length:count},(_,i)=><button key={i} className={position===i?'active':''} aria-label={`${b.title}: ${ui.page} ${i+1}`} aria-pressed={position===i} onClick={()=>{const el=rail.current;if(el)el.scrollTo({left:i*el.clientWidth,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}}/>)}</div>}</div>
  </section>
}
function Hero({section:b,ui,link}:{section:Section;ui:Record<string,string>;link:(label:string,to:string,className?:string)=>ReactNode}){
  const touch=useRef<{x:number;y:number}|null>(null)
  const slides=b.items.filter(x=>x.visible!==false),[index,setIndex]=useState(0),[paused,setPaused]=useState(false),[hover,setHover]=useState(false),[focused,setFocused]=useState(false),[reduced,setReduced]=useState(true)
  useEffect(()=>{const query=window.matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setReduced(query.matches);update();query.addEventListener('change',update);return()=>query.removeEventListener('change',update)},[])
  useEffect(()=>{if(paused||hover||focused||reduced||slides.length<2)return;const timer=setInterval(()=>setIndex(i=>(i+1)%slides.length),5000);return()=>clearInterval(timer)},[paused,hover,focused,reduced,slides.length])
  const active=index%Math.max(slides.length,1),slide=slides[active]
  const select=(next:number)=>setIndex((next+Math.max(slides.length,1))%Math.max(slides.length,1))
  return <section className={`hero ${mediaUrl(slide?.imageUrl||b.imageUrl)?'has-image':''} ${!paused&&!hover&&!focused&&!reduced?'is-playing':''}`} aria-roledescription="carousel" aria-label={b.eyebrow} onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} onFocusCapture={()=>setFocused(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocused(false)}}><div className="hero-grid" onTouchStart={e=>{touch.current={x:e.touches[0].clientX,y:e.touches[0].clientY}}} onTouchEnd={e=>{if(!touch.current)return;const dx=e.changedTouches[0].clientX-touch.current.x,dy=e.changedTouches[0].clientY-touch.current.y;touch.current=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){select(active+(dx<0?1:-1));setPaused(true)}}}><div className="hero-copy" key={slide?.id}><span className="eyebrow"><span className="tiny-square"/>{b.eyebrow}</span><h1>{slide?.title||b.title}</h1><p>{slide?.body||b.body}</p>{b.ctaLabel&&link(b.ctaLabel,b.ctaHref||'/solutions')}</div><Picture url={slide?.imageUrl||b.imageUrl} alt={slide?.imageAlt||b.imageAlt} className="hero-picture" key={`image-${slide?.id||b.id}`}/></div><div className="container carousel-controls"><span className="slide-count">{String(active+1).padStart(2,'0')}<span> / {String(slides.length||1).padStart(2,'0')}</span></span><div className="dots">{slides.map((x,i)=><button key={x.id} className={i===active?'active':''} aria-label={`${ui.slide} ${i+1}`} aria-pressed={i===active} onClick={()=>select(i)}/>)}</div><div className="carousel-buttons"><button className="icon-button" aria-label={ui.previous} onClick={()=>select(active-1)}>←</button><button className="icon-button" aria-label={paused?ui.play:ui.pause} aria-pressed={paused} onClick={()=>setPaused(!paused)}>{paused?'▷':'Ⅱ'}</button><button className="icon-button" aria-label={ui.next} onClick={()=>select(active+1)}>→</button></div></div></section>
}
function Card({entry:e,to,more,category}:{entry:Entry;to:string;more:string;category:string}){return <Link className="card" href={to}><Picture url={e.imageUrl} alt={e.imageAlt}/><div className="card-copy"><span className="eyebrow">{category}</span><h3>{e.title}</h3><p>{e.excerpt}</p><span className="card-bottom">{e.date&&<time dateTime={e.date}>{e.date.slice(0,10)}</time>}<span>{more} ↗</span></span></div></Link>}
function Listing({entries,kind,ui,href}:{entries:Entry[];kind:string;ui:Record<string,string>;href:(s:string)=>string}){
  const params=useSearchParams(),router=useRouter(),pathname=usePathname(),q=params.get('q')||'',category=params.get('category')||'',year=params.get('year')||'',school=params.get('school')||''
  const update=(key:string,value:string)=>{const next=new URLSearchParams(params.toString());if(value)next.set(key,value);else next.delete(key);next.delete('page');router.push(pathname+'?'+next.toString(),{scroll:false})}
  const filtered=entries.filter(e=>e.visible!==false&&(!category||e.category===category)&&(!year||e.year===year)&&(!school||e.school.toLowerCase().includes(school.toLowerCase()))&&(!q||`${e.title} ${e.excerpt} ${e.school}`.toLowerCase().includes(q.toLowerCase())))
  const count=Math.max(1,Math.ceil(filtered.length/9)),page=Math.max(1,Math.min(count,Number(params.get('page'))||1))
  return <section className="container section listing"><div className="filters">{kind==='solutions'?<div className="tabs" role="group" aria-label={ui.category}>{['','schools','independent'].map(x=><button key={x} className={category===x?'selected':''} aria-pressed={category===x} onClick={()=>update('category',x)}>{ui[x]||ui.all}</button>)}</div>:<label>{ui.category}<select value={category} onChange={e=>update('category',e.target.value)}><option value="">{ui.all}</option>{[...new Set(entries.map(e=>e.category))].filter(Boolean).map(c=><option key={c} value={c}>{ui[c]||c}</option>)}</select></label>}{kind==='events'&&<><label>{ui.year}<select value={year} onChange={e=>update('year',e.target.value)}><option value="">{ui.all}</option>{[...new Set(entries.map(e=>e.year))].sort().reverse().map(y=><option key={y}>{y}</option>)}</select></label><label>{ui.school}<input value={school} onChange={e=>update('school',e.target.value)}/></label></>}<label className="search-field">{ui.search}<input type="search" placeholder={ui.searchPlaceholder} value={q} onChange={e=>update('q',e.target.value)}/></label><button className="text-button" onClick={()=>router.push(pathname+(params.has('template')?'?template=1':''),{scroll:false})}>{ui.reset} ↺</button></div>{filtered.length?<div className="cards">{filtered.slice((page-1)*9,page*9).map(e=><Card key={e.id} entry={e} to={href('/'+kind+'/'+e.slug)} more={ui.learnMore} category={ui[e.category]||e.category}/>)}</div>:<div className="empty-state">{ui.noResults}</div>}{count>1&&<nav className="pagination" aria-label={ui.page}>{Array.from({length:count},(_,i)=><button key={i} aria-current={page===i+1?'page':undefined} onClick={()=>{const next=new URLSearchParams(params.toString());next.set('page',String(i+1));router.push(pathname+'?'+next.toString(),{scroll:false})}}>{i+1}</button>)}</nav>}</section>
}
function Timeline({entries,ui}:{entries:Entry[];ui:Record<string,string>}){const [index,setIndex]=useState(0);return <section className="container section timeline"><h2>{ui.timeline}</h2><div className="timeline-tabs" role="group" aria-label={ui.year}>{entries.map((e,i)=><button key={e.id} aria-pressed={i===index} onClick={()=>setIndex(i)}>{e.year}</button>)}</div>{entries.map((e,i)=><div className={`timeline-panel ${i===index?'current':''}`} key={e.id}><span className="timeline-year">{e.year}</span><h3>{e.title}</h3><Paragraphs text={e.body}/><Picture url={e.imageUrl} alt={e.imageAlt}/></div>)}<div className="timeline-controls"><button className="icon-button" aria-label={ui.previous} disabled={index===0} onClick={()=>setIndex(index-1)}>←</button><button className="icon-button" aria-label={ui.next} disabled={index>=entries.length-1} onClick={()=>setIndex(index+1)}>→</button></div></section>}
function Gallery({items,title,close,previous,next}:{items:Item[];title:string;close:string;previous:string;next:string}){const dialog=useRef<HTMLDialogElement>(null),[index,setIndex]=useState(0),photos=items.filter(x=>x.visible!==false&&mediaUrl(x.imageUrl));return <section className="section gallery"><h2>{title}</h2><div className="cards">{items.filter(x=>x.visible!==false).map(item=><button className="gallery-item" key={item.id} disabled={!mediaUrl(item.imageUrl)} aria-label={item.imageAlt||title} onClick={()=>{setIndex(photos.findIndex(x=>x.id===item.id));dialog.current?.showModal()}}><Picture url={item.imageUrl} alt={item.imageAlt}/></button>)}</div><dialog ref={dialog} className="lightbox" onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}} onKeyDown={e=>{if(e.key==='ArrowRight')setIndex((index+1)%photos.length);if(e.key==='ArrowLeft')setIndex((index-1+photos.length)%photos.length)}}><button className="dialog-close icon-button" aria-label={close} onClick={()=>dialog.current?.close()}>✕</button>{photos[index]&&<img src={photos[index].imageUrl} alt={photos[index].imageAlt||''}/>}<div><button className="icon-button" aria-label={previous} onClick={()=>setIndex((index-1+photos.length)%photos.length)}>←</button><button className="icon-button" aria-label={next} onClick={()=>setIndex((index+1)%photos.length)}>→</button></div></dialog></section>}
export function ContactForm({ui,locale,demo,source,privacyHref,solution,sectionHeading}:{ui:Record<string,string>;locale:Locale;demo:boolean;source:string;privacyHref:string;solution?:string;sectionHeading?:string}){
  const [state,setState]=useState('idle'),submissionId=useRef('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (!form.reportValidity()) return
    if (demo) {
      setState('demo')
      return
    }

    setState('sending')
    if (!submissionId.current) submissionId.current = crypto.randomUUID()
    const data = new FormData(form)
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...Object.fromEntries(data), consent: data.get('consent') === 'on',
          locale, source, solution: solution || undefined, submissionId: submissionId.current,
        }),
      })
      if (!response.ok) throw new Error('Submission failed')
      const result = await response.json()
      if (result.preview) {
        setState('demo')
        return
      }
      setState('success')
      form.reset()
      submissionId.current = ''
    } catch {
      setState('failure')
    }
  }
  const normalizeHeading=(text:string)=>text.trim().toLowerCase().replace(/^contact us$/, 'contact')
  const showHeading=ui.formTitle && (!sectionHeading || normalizeHeading(sectionHeading)!==normalizeHeading(ui.formTitle))
  return <form className="contact-form" aria-label={ui.formTitle} onSubmit={submit}>{showHeading&&<h2>{ui.formTitle}</h2>}<p>{ui.formIntro}</p><div className="form-grid"><label>{ui.name} *<input name="name" autoComplete="name" required maxLength={120}/></label><label>{ui.school} *<input name="organisation" autoComplete="organization" required maxLength={200}/></label><label>{ui.email} *<input name="email" type="email" autoComplete="email" required maxLength={254}/></label><label>{ui.phone}<input name="phone" type="tel" autoComplete="tel" maxLength={40}/></label></div><label>{ui.message} *<textarea name="message" required rows={4} maxLength={5000}/></label><label className="honeypot" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off"/></label><label className="consent"><input name="consent" type="checkbox" required/><span>{ui.consent} <Link href={privacyHref}>{ui.privacy}</Link></span></label><button className="button" disabled={state==='sending'}>{state==='sending'?ui.sending:ui.send}<span aria-hidden="true">↗</span></button><div role="status" aria-live="polite">{['success','failure','demo'].includes(state)&&<p className={`feedback ${state}`}>{ui[state]}</p>}</div></form>
}
