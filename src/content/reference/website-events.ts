import type {Media} from '../../payload-types'
import {mediaUrl, type ContentPage, type Item, type Locale} from '../model'
import {referenceMarker} from './routes'
import {escapeReferenceText} from './render'

/** Drafts can have an empty translation or an unselected photo. */
type EventCard = {
  slug: string
  title?: string | null
  date?: string | null
  photo?: Media | number | null
  photoAlt?: string | null
}

type EventDetail = EventCard & {summary?: string | null; body?: string | null}

const copy = {
  en: {events: 'Events', untitled: 'Untitled event'},
  'zh-Hant': {events: '活動', untitled: '未命名活動'},
}

function photoTag(event: EventCard, size: 'card' | 'hero') {
  const photo = event.photo
  if (!photo || typeof photo !== 'object') return ''
  const src = mediaUrl(photo.sizes?.[size]?.url || photo.url || '')
  if (!src) return ''
  return `<img src="${escapeReferenceText(src)}" alt="${escapeReferenceText(event.photoAlt || '')}">`
}

function displayDate(date: string | null | undefined, locale: Locale) {
  if (!date || !Number.isFinite(Date.parse(date))) return ''
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'zh-HK', {
    timeZone: 'Asia/Hong_Kong', day: 'numeric', month: 'short', year: 'numeric',
  }).format(new Date(date))
}

function schoolYear(date: string | null | undefined) {
  if (!date || !Number.isFinite(Date.parse(date))) return ''
  const [year, month] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(date)).split('-').map(Number)
  const start = month >= 9 ? year : year - 1
  return `${start}-${String(start + 1).slice(-2)}`
}

function cardMarkup(event: EventCard, locale: Locale) {
  const title = escapeReferenceText(event.title || copy[locale].untitled)
  const href = `/${locale}/events/${encodeURIComponent(event.slug)}`
  return `<li data-event-year="${schoolYear(event.date)}"><div class="box">
    <div class="pic"><a href="${href}" aria-label="${title}">${photoTag(event, 'card')}</a></div>
    <div class="textBox"><div class="title"><a href="${href}" style="color: #6acdde;">${title}</a></div>
    <div class="date">${displayDate(event.date, locale)}</div></div></div></li>`
}

/** Both captured listings share this grid. Preserve the editable bindings in its original cards. */
export function addWebsiteEventCards(page: ContentPage, events: EventCard[], locale: Locale): ContentPage {
  if (!events.length) return page
  const cards = events.map(event => cardMarkup(event, locale)).join('')
  const grid = /<div class="wrap albumList">\s*<ul class="cardList">/
  const sections = page.sections.map(section => {
    if (!section.body || !grid.test(section.body)) return section
    return {...section, body: section.body.replace(grid, opening => opening + cards)}
  })
  return {...page, sections}
}

/** Detail uses the existing album shell and site-wide header, footer, widgets and language switch. */
export function websiteEventPage(event: EventDetail, locale: Locale, styles: Item[]): ContentPage {
  const title = event.title || copy[locale].untitled
  const heading = escapeReferenceText(title)
  const indexURL = `/${locale}/events`
  const paragraphs = (event.body || '').split(/\r?\n\s*\r?\n/u).filter(Boolean)
    .map(paragraph => `<p>${escapeReferenceText(paragraph).replace(/\r?\n/g, '<br>')}</p>`).join('')
  const photo = photoTag(event, 'hero')
  const html = `<section class="breadcrumbBox"><div class="wrap breadcrumb">
    <a href="${indexURL}">${copy[locale].events}</a><span aria-current="page">${heading}</span>
    </div></section>
    <article class="sectionAlbumBox website-event"><div class="wrap">
    <div class="introduction"><div class="textBox"><h1 class="title">${heading}</h1>
    <div class="date">${displayDate(event.date, locale)}</div></div></div>
    ${photo ? `<div class="event-photo">${photo}</div>` : ''}
    <div class="sectionText">${event.summary ? `<p><strong>${escapeReferenceText(event.summary)}</strong></p>` : ''}${paragraphs}</div>
    <div class="btn2 bg left"><a class="tt-p" href="${indexURL}">${copy[locale].events}</a></div>
    </div></article>`
  const slug = `events--${event.slug}`
  return {
    id: slug, slug, title, description: event.summary || '',
    sections: [{id: slug, kind: 'split', eyebrow: referenceMarker, title, body: html, visible: true, items: styles}],
  }
}
