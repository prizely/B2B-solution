import type {ContentPage, Locale} from '../model'
import {referenceMarker} from './routes'

const labels = {
  en: {
    home: 'Home', about: 'About us', solutions: 'Solutions', events: 'Events', news: 'News',
    contact: 'Contact', privacy: 'Privacy notice', careers: 'Careers', milestones: 'Milestones',
    headline: 'Your headline', introduction: 'A short introduction to your organisation.',
    aboutText: 'Add your organisation’s introduction here.', solutionText: 'Add a description of your services here.',
    noEvents: 'No events to display.', noNews: 'No news has been published yet.',
    noCareers: 'No openings have been posted yet.', noMilestones: 'No milestones have been added yet.',
    privacyText: 'Your privacy notice goes here.', language: '繁體中文', menu: 'Menu',
    search: 'Search events', year: 'School year', allYears: 'All years', apply: 'Filter', reset: 'Reset',
  },
  'zh-Hant': {
    home: '主頁', about: '關於我們', solutions: '方案', events: '活動', news: '最新消息',
    contact: '聯絡我們', privacy: '私隱聲明', careers: '加入我們', milestones: '里程碑',
    headline: '你的主標題', introduction: '在這裡簡介你的機構。',
    aboutText: '在這裡加入機構簡介。', solutionText: '在這裡加入服務介紹。',
    noEvents: '暫無活動可供顯示。', noNews: '暫未發布消息。',
    noCareers: '暫未刊登職位。', noMilestones: '暫未加入里程碑。',
    privacyText: '在這裡加入私隱聲明。', language: 'English', menu: '選單',
    search: '搜尋活動', year: '學年', allYears: '所有學年', apply: '篩選', reset: '重設',
  },
} as const

const routes = ['home', 'about', 'solutions', 'events', 'news', 'contact', 'privacy', 'careers', 'milestones'] as const
type Route = typeof routes[number]

function pageLink(locale: Locale, route: Route, className = '') {
  const href = route === 'home' ? `/${locale}` : `/${locale}/${route}`
  return `<a class="${className}" href="${href}">${labels[locale][route]}</a>`
}

export function starterSharedLayout(locale: Locale) {
  const copy = labels[locale]
  const menu = (['about', 'solutions', 'events', 'news', 'contact'] as const)
    .map(route => `<li>${pageLink(locale, route, 'link')}</li>`).join('')
  return {
    referenceMode: 'true',
    referenceHeader: `<header class="starter-header"><div class="wrap">
      <div class="logo"><a href="{{homeUrl}}"><img src="{{logoUrl}}" alt="{{logoAlt}}"><span>{{brand}}</span></a></div>
      <nav class="menu"><ul>${menu}</ul></nav>
      <div class="social"><a class="lang-social" href="{{alternateUrl}}">${copy.language}</a></div>
      <button class="mobileMenuButton" type="button">${copy.menu}</button>
    </div></header>`,
    referenceFooter: `<footer class="starter-footer"><div class="wrap"><div class="left"><span>{{brand}}</span> {{copyright}}</div>
      <nav>${pageLink(locale, 'milestones')}${pageLink(locale, 'careers')}${pageLink(locale, 'contact')}${pageLink(locale, 'privacy')}</nav>
    </div></footer>`,
    referenceWidgets: '',
  }
}

// The binder turns even an empty image source into a CMS field. The public renderer
// omits the empty image while retaining its frame for a future upload.
const photoSlot = '<div class="starter-photo"><img src="" alt=""></div>'

function pageBody(locale: Locale, route: Route) {
  const copy = labels[locale]
  if (route === 'home') {
    const links = (['solutions', 'events', 'news'] as const).map(key => pageLink(locale, key, 'starter-tile')).join('')
    return `<main><section class="wrap starter-hero">
      <div><h1>${copy.headline}</h1><p>${copy.introduction}</p>${pageLink(locale, 'about', 'starter-action')}</div>${photoSlot}
      </section><nav class="wrap starter-links">${links}</nav></main>`
  }
  const heading = `<h1>${copy[route]}</h1>`
  if (route === 'events') return `<main class="starter-events"><section class="wrap starter-heading">${heading}</section>
    <section class="wrap filterSection"><form><label>${copy.search}<input name="name" type="search"></label>
    <label>${copy.year}<select id="albyear"><option value="">${copy.allYears}</option></select></label>
    <button type="submit" class="starter-action">${copy.apply}</button><button id="reset_filter" type="reset">${copy.reset}</button></form></section>
    <div class="wrap albumList"><ul class="cardList"></ul><p class="starter-empty">${copy.noEvents}</p></div></main>`
  if (route === 'contact') return `<main class="wrap starter-contact"><section class="starter-heading">${heading}</section>
    <section class="starter-form"><div data-inquiry-slot="contact"></div></section></main>`
  if (route === 'about' || route === 'solutions') return `<main><section class="wrap starter-hero">
    <div>${heading}<p>${route === 'about' ? copy.aboutText : copy.solutionText}</p>${pageLink(locale, 'contact', 'starter-action')}</div>${photoSlot}</section></main>`
  const message = {news: copy.noNews, careers: copy.noCareers, milestones: copy.noMilestones, privacy: copy.privacyText}
  return `<main class="wrap starter-page"><section class="starter-heading">${heading}</section>
    <section class="starter-copy"><p>${message[route]}</p></section></main>`
}

export function starterPages(locale: Locale): ContentPage[] {
  return routes.map(slug => {
    const title = labels[locale][slug]
    return {
      id: slug, slug, title, description: title,
      sections: [{id: `${slug}-layout`, kind: 'split', eyebrow: referenceMarker,
        title, body: pageBody(locale, slug), visible: true, items: []}],
    }
  })
}
