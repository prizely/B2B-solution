import type {ContentPage,SiteContent} from '../model'

export const referenceMarker='trumptech-reference'
export function isReferencePage(page?:ContentPage){return page?.sections.some(section=>section.eyebrow===referenceMarker)}
export function referenceSlug(path:string[]){return path.map(part=>{try{return decodeURIComponent(part)}catch{return part}}).join('--').toLowerCase().replace(/[^a-z0-9-]/g,'-')||'home'}
export function referencePage(content:SiteContent,path:string[]){return content.pages.find(page=>page.slug===referenceSlug(path)&&isReferencePage(page))}
export function referencePath(page:Pick<ContentPage, 'slug'>){return page.slug==='home'?'':page.slug.replaceAll('--','/')}
