import Link from 'next/link'
import {redirect} from 'next/navigation'
import {DefaultTemplate} from '@payloadcms/next/templates'
import type {AdminViewServerProps, CollectionSlug} from 'payload'
import {loadMarketingDashboard} from './marketing-dashboard-data'
import {MarketingRecordLists} from './MarketingRecordLists'
import './marketing-records.css'

export async function MarketingDashboard({initPageResult, params, searchParams, viewActions}: AdminViewServerProps) {
  const {req, locale: selectedLocale, permissions} = initPageResult
  if (!req.user) redirect(req.payload.config.routes.admin + '/login')
  const locale = selectedLocale?.code === 'en' ? 'en' : 'zh-Hant'
  const englishUI = req.i18n.language === 'en'
  const tt = (zh: string, en: string) => englishUI ? en : zh
  const data = await loadMarketingDashboard(req, locale)
  const admin = req.payload.config.routes.admin
  const list = (slug: CollectionSlug, create = false) =>
    `${admin}/collections/${slug}${create ? '/create' : ''}?locale=${locale}`
  const canCreate = (slug: CollectionSlug) => permissions.collections?.[slug]?.create === true
  const now = new Date()
  const language = englishUI ? 'en-GB' : 'zh-TW'
  const fullDate = new Intl.DateTimeFormat(language, {timeZone: 'Asia/Taipei', dateStyle: 'full'})
  const unavailable = tt('暫時無法讀取資料','Records are temporarily unavailable')
  const pageLabel = tt('網站頁面','Website pages')
  const opportunityLabel = tt('合作商機','Opportunities')
  const inquiryLabel = tt('待處理詢問','New inquiries')
  const metrics = [
    {label: pageLabel, data: data.pages, href: list('pages')},
    {label: opportunityLabel, data: data.opportunities, href: list('opportunities')},
    {label: inquiryLabel, data: data.inquiries, href: list('inquiries') + '&where[status][equals]=new'},
  ]
  const editPage = tt('編輯頁面','Edit a page')
  const settingsHref = data.settingsHref ?? list('site-settings')
  const mediaLabel = tt('媒體素材庫','Media library')
  const tools = [
    {title: editPage, description: tt('修改頁面上的文字、圖片和按鈕。','Change text, photos and buttons.'), href: list('pages')},
    {title: tt('更新網站資訊','Update site information'), description: tt('修改全站共用的頁尾和聯絡連結。','Update the shared footer and contact links.'), href: settingsHref},
    {title: canCreate('media') ? tt('上傳圖片','Upload an image') : mediaLabel, description: tt('管理網站頁面可使用的圖片。','Manage photos for your pages.'), href: list('media',canCreate('media'))},
    {title: tt('跟進合作商機','Follow up with partners'), description: tt('查看合作階段，安排下一步。','Review progress and schedule the next step.'), href: list('opportunities')},
  ]

  return <DefaultTemplate req={req} i18n={req.i18n} locale={selectedLocale} permissions={permissions}
    payload={req.payload} user={req.user} params={params} searchParams={searchParams} viewActions={viewActions}
    visibleEntities={{collections: initPageResult.visibleEntities.collections, globals: initPageResult.visibleEntities.globals}}>
    <div className="marketing-desk" lang={englishUI ? 'en' : 'zh-Hant'}>
    <nav className="desk-navigation" aria-label={tt('工作台捷徑','Dashboard shortcuts')}>
      <Link href={admin + '?locale=' + locale}>{tt('網站編輯','Edit website')}</Link>
      <Link href={settingsHref}>{tt('網站資訊','Site settings')}</Link>
      <Link href={list('media')}>{mediaLabel}</Link>
    </nav>
    <header className="desk-hero">
      <time dateTime={now.toISOString()}>{fullDate.format(now)}</time>
      <h1>{tt('行銷工作台','Marketing workspace')}</h1>
      <div className="desk-actions"><Link className="desk-primary" href={list('pages')}>{editPage}</Link>
        {canCreate('opportunities') && <Link className="desk-outline" href={list('opportunities',true)}>{tt('新增合作商機','New opportunity')}</Link>}
      </div>
    </header>
    <div className="desk-body">
      <section className="desk-panel" id="desk-content">
        <div className="desk-panel-head"><h2>{tt('常用工作','Common tasks')}</h2><Link href={`/${locale}`}>{tt('查看網站','View website')} · {locale === 'en' ? 'English' : '繁體中文'}</Link></div>
        <div className="desk-tools">{tools.map(tool => <Link href={tool.href} key={tool.href}><strong>{tool.title}</strong><span>{tool.description}</span></Link>)}</div>
        <div className="desk-quick">{canCreate('pages') && <Link href={list('pages',true)}>{tt('新增頁面','New page')}</Link>}
          <Link href={list('media')}>{mediaLabel}{data.media.total != null && ` (${data.media.total})`}</Link>
          <Link href={list('website-events')}>{tt('網站活動','Website events')}{data.events.total != null && ` (${data.events.total})`}</Link>
          {canCreate('website-events') && <Link href={list('website-events',true)}>{tt('新增活動','New event')}</Link>}</div>
      </section>
      <div className="desk-metrics">{metrics.map(metric => <Link href={metric.href} key={metric.label}>
        <span>{metric.label}</span><strong aria-label={metric.data.total === null ? unavailable : undefined}>{metric.data.total ?? '—'}</strong>
      </Link>)}</div>
      <MarketingRecordLists data={data} list={list} englishUI={englishUI} now={now} />
      {(!process.env.SMTP_HOST || !process.env.SMTP_FROM || !process.env.NOTIFICATION_EMAIL) &&
        <aside className="desk-notice">{tt('尚未設定通知郵件。網站仍會儲存詢問，請在收件匣查看；密碼重設亦需要郵件設定。','Email delivery is not configured. Inquiries are saved in the inbox. Password resets also require email configuration.')}</aside>}
    </div>
  </div></DefaultTemplate>
}
