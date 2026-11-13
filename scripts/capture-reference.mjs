// Refresh the locally hosted visual reference. No third-party scripts or forms execute here.
import fs from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {parseHTML} from 'linkedom'

const origin='https://www.trumptech.com'
const out='public/reference'
const cache='artifacts/reference'
await fs.mkdir(`${out}/assets`,{recursive:true})
await fs.mkdir(cache,{recursive:true})
const manifest=JSON.parse(await fs.readFile(`${cache}/assets.json`,'utf8').catch(()=>'{}'))
const inflight=new Map(), failures=[]
const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,16)
const absolute=(value,base=origin+'/')=>new URL(value.replaceAll('&amp;','&').trim(),base).href
async function fetchFile(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(45000),headers:{'User-Agent':'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36'}})
  if(!response.ok)throw new Error(`${response.status}: ${url}`)
  return response
}
async function asset(value,base=origin+'/'){
  if(!value||/^(data:|#)/i.test(value))return value
  const url=absolute(value,base)
  if(manifest[url])return manifest[url]
  if(inflight.has(url))return inflight.get(url)
  const promise=(async()=>{
    try{
      const response=await fetchFile(url)
      const type=response.headers.get('content-type')||''
      const css=type.includes('text/css')||new URL(url).pathname.endsWith('.css')
      const extension=css?'.css':path.extname(new URL(url).pathname).slice(0,8)|| (type.includes('font')?'.woff2':'.bin')
      const local=`/reference/assets/${hash(url)}${extension}`
      if(css){
        let source=await response.text()
        const matches=[...source.matchAll(/url\(\s*['"]?([^)'"\s]+)['"]?\s*\)|@import\s+['"]([^'"]+)['"]/g)]
        for(const match of matches){
          const remote=match[1]||match[2]
          if(/^(data:|#)/i.test(remote))continue
          const localized=await asset(remote,url)
          source=source.replaceAll(remote,localized)
        }
        await fs.writeFile('public'+local,source)
      }else await fs.writeFile('public'+local,Buffer.from(await response.arrayBuffer()))
      manifest[url]=local
      return local
    }catch(error){failures.push({url,error:String(error)});return url}
  })()
  inflight.set(url,promise)
  return promise
}
async function pool(items,fn,size=6){
  let cursor=0
  await Promise.all(Array.from({length:Math.min(size,items.length)},async()=>{while(cursor<items.length){const item=items[cursor++];await fn(item)}}))
}
const rawPages=new Map()
const roots=['','overview','milestone','vacancy','solutions','album','news','contact','privacy']
const start= ['zh','en'].flatMap(lang=>roots.map(route=>`/${lang}${route?'/'+route:''}`))
async function capture(route){
  const filename=`${cache}/page-${hash(route)}.html`
  try{
    let html=await fs.readFile(filename,'utf8').catch(()=>null)
    if(!html){html=await (await fetchFile(origin+route)).text();await fs.writeFile(filename,html)}
    const {document}=parseHTML(html)
    if(!document.querySelector('.wrapBox'))return
    rawPages.set(route,document)
    console.log(`Page ${route}`)
  }catch(error){failures.push({url:origin+route,error:String(error)})}
}
await pool(start,capture,4)
const children=new Set()
for(const [route,doc] of rawPages){
  if(!/\/(?:zh|en)(?:\/(?:solutions|album|news|vacancy))?$/.test(route))continue
  for(const a of doc.querySelectorAll('a[href]')){
    const raw=a.getAttribute('href')
    if(!raw||/^(#|mailto:|tel:|javascript:)/.test(raw))continue
    const url=new URL(raw,origin+'/')
    if(url.hostname==='www2020stg.trumptech.com')url.hostname='www.trumptech.com'
    if(url.origin===origin&&/^\/(zh|en)\/(solutions|product|album|news|vacancy)\/[^?#]+$/.test(url.pathname))children.add(url.pathname.replace(/\/$/,''))
  }
}
await pool([...children],capture,4)
const aliases={overview:'about',milestone:'milestones',vacancy:'careers',album:'events'}
function routePath(source){
  const parts=source.split('/').filter(Boolean)
  if(parts[0]==='zh')parts[0]='zh-Hant'
  if(aliases[parts[1]])parts[1]=aliases[parts[1]]
  return '/'+parts.join('/')
}
function link(value){
  if(!value||/^(#|mailto:|tel:)/.test(value))return value
  if(/^javascript:/i.test(value))return '#'
  const url=new URL(value,origin+'/')
  if(url.hostname==='www2020stg.trumptech.com')url.hostname='www.trumptech.com'
  if(url.origin===origin){
    const route=url.pathname.replace(/\/$/,'')||'/zh'
    if(rawPages.has(route))return routePath(route)+url.search+url.hash
  }
  return url.href
}
const pages=[]
await pool([...rawPages],async([route,document])=>{
  const styles=[]
  for(const el of document.querySelectorAll('link[rel="stylesheet"]'))styles.push(await asset(el.getAttribute('href'),origin+route))
  let inline=[...document.querySelectorAll('style')].map(el=>el.textContent).join('\n')
  for(const match of [...inline.matchAll(/url\(['"]?([^)'"\s]+)['"]?\)/g)])inline=inline.replaceAll(match[1],await asset(match[1],origin+route))
  if(inline.trim()){
    const local=`/reference/assets/${hash(route+'inline')}.css`
    await fs.writeFile('public'+local,inline);styles.push(local)
  }
  for(const script of document.querySelectorAll('script')){
    if(script.textContent.includes('hbspt.forms.create')){
      const target=script.textContent.match(/target\s*:\s*['"]([^'"]+)['"]/)?.[1]
      const host=target?document.querySelector(target):script.parentElement
      if(host&&!host.querySelector('[data-inquiry-slot]')){const slot=document.createElement('div');slot.setAttribute('data-inquiry-slot','');host.appendChild(slot)}
    }
  }
  for(const el of document.querySelectorAll('script,noscript,meta,link,style,input[name="_token"]'))el.remove()
  for(const el of document.querySelectorAll('*')){
    for(const attr of [...el.attributes])if(/^on/i.test(attr.name)||['srcdoc','nonce','integrity'].includes(attr.name))el.removeAttribute(attr.name)
    if(el.hasAttribute('href'))el.setAttribute('href',link(el.getAttribute('href')))
    if(el.hasAttribute('target'))el.setAttribute('rel','noopener noreferrer')
  }
  const media=[...document.querySelectorAll('img,source,video')]
  await pool(media,async el=>{
    const source=el.getAttribute('data-src')||el.getAttribute('src')
    if(source)el.setAttribute('src',await asset(source,origin+route))
    el.removeAttribute('data-src');el.classList.remove('lazy')
    if(el.hasAttribute('poster'))el.setAttribute('poster',await asset(el.getAttribute('poster'),origin+route))
    el.removeAttribute('srcset')
  },5)
  for(const form of document.querySelectorAll('form')){form.removeAttribute('action');form.setAttribute('data-local-form','true')}
  // HubSpot/analytics scripts are deliberately excluded; contact submissions use our own API.
  for(const el of document.querySelectorAll('[style]')){
    let style=el.getAttribute('style')
    for(const match of [...style.matchAll(/url\(['"]?([^)'"\s]+)['"]?\)/g)])style=style.replaceAll(match[1],await asset(match[1],origin+route))
    el.setAttribute('style',style)
  }
  const wrap=document.querySelector('.wrapBox'),header=wrap.querySelector('header'),footer=wrap.querySelector('footer')
  for(const modal of document.querySelectorAll('.formBookingBox'))if(!wrap.contains(modal))wrap.appendChild(modal)
  const headerHtml=header?.outerHTML||'',footerHtml=footer?.outerHTML||''
  header?.remove();footer?.remove()
  const widgets=[...document.querySelectorAll('.footer-widget,#contact-by-whatsapp-web')].map(el=>el.outerHTML).join('')
  const currentPath=routePath(route),parts=currentPath.split('/').filter(Boolean)
  const locale=parts.shift(),slug=parts.join('--')||'home'
  const heading=wrap.querySelector('.sectionTitle,.pageTitle,.titleStyle1,.tt-header,h1,h2')?.textContent.trim()
  pages.push({locale,slug,path:currentPath,source:origin+route,title:heading||document.title||slug,styles,header:headerHtml,footer:footerHtml,widgets,html:wrap.innerHTML})
},3)
const scripts={jquery:await asset(origin+'/js/jquery-1.12.4.min.js'),slick:await asset(origin+'/js/slick/slick.min.js')}
await fs.mkdir('src/content/reference',{recursive:true})
await fs.writeFile('src/content/reference/pages.json',JSON.stringify({capturedAt:new Date().toISOString(),scripts,pages},null,2))
await fs.writeFile('src/content/reference/scripts.json',JSON.stringify(scripts,null,2))
await fs.writeFile(`${cache}/assets.json`,JSON.stringify(manifest,null,2))
await fs.writeFile(`${cache}/failures.json`,JSON.stringify(failures,null,2))
console.log(JSON.stringify({pages:pages.length,assets:Object.keys(manifest).length,failures:failures.length}))
