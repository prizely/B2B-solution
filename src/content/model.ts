import type {ReferenceEditorValue} from './reference/editing'
export type Locale = 'zh-Hant' | 'en'
export const locales: Locale[] = ['zh-Hant', 'en']
export type Picture = { url?: string; alt?: string } | null
export type Item = { id: string; title: string; body?: string; value?: string; href?: string; imageUrl?: string; imageAlt?: string; visible?: boolean }
export type Section = { id: string; kind: 'hero'|'split'|'stats'|'partners'|'faq'|'team'; title: string; eyebrow?: string; body?: string; imageUrl?: string; imageAlt?: string; image?: Picture; ctaLabel?: string; ctaHref?: string; reverse?: boolean; visible?: boolean; items: Item[] }
export type ContentPage = { id: string; slug: string; title: string; description: string; sections: Section[]; referenceContent?:ReferenceEditorValue }
export type Entry = { id: string; slug: string; title: string; excerpt: string; body: string; category: string; date: string; school: string; year: string; imageUrl: string; imageAlt: string; image?: Picture; gallery: Item[]; features: Item[]; related: string[]; applyEmail: string; visible: boolean }
export const collections = ['solutions','news','events','careers','milestones'] as const
export type ContentCollection = typeof collections[number]
export type Settings = { brand: string; tagline: string; logoUrl: string; logoAlt: string; phone: string; email: string; address: string; mapUrl: string; whatsapp: string; copyright: string; background: string; primary: string; nav: Item[]; social: Item[]; ui: Record<string,string>; referenceContent?:ReferenceEditorValue }
export type SiteContent = { settings: Settings; pages: ContentPage[]; solutions: Entry[]; news: Entry[]; events: Entry[]; careers: Entry[]; milestones: Entry[]; categories:{id:string;slug:string;title:string}[] }
export type TemplateContent = Record<Locale,SiteContent>
export const storageKey = 'education-b2b:blank-template:v3'
export function validHref(value?: string) { return !value || /^(\/(?!\/)|https?:\/\/|mailto:|tel:|#)/i.test(value) }
export function mediaUrl(value?: string) { return value && /^(\/(?!\/)|https?:\/\/)/i.test(value) ? value : '' }
export function isLocale(value: string): value is Locale { return locales.includes(value as Locale) }
