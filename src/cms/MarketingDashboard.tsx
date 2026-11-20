import Link from 'next/link'
import type {AdminViewServerProps, CollectionSlug} from 'payload'
import {loadMarketingDashboard, type DashboardSection} from './marketing-dashboard-data'

export async function MarketingDashboard({initPageResult}: AdminViewServerProps) {
  const {req, locale: selectedLocale, permissions} = initPageResult
  if (!req.user) return null
  const locale = selectedLocale?.code === 'en' ? 'en' : 'zh-Hant'
  const englishUI = req.i18n.language === 'en'
  const tt = (zh: string, en: string) => englishUI ? en : zh
  const data = await loadMarketingDashboard(req, locale)
  const admin = req.payload.config.routes.admin
  const list = (slug: CollectionSlug, create = false) =>
    `${admin}/collections/${slug}${create ? '/create' : ''}?locale=${locale}`
  const canCreate = (slug: CollectionSlug) => permissions.collections?.[slug]?.create === true
  const formatDate = (value: string, long = false) => new Intl.DateTimeFormat(
    englishUI ? 'en-GB' : 'zh-TW',
    {timeZone: 'Asia/Taipei', month: long ? 'long' : 'short', day: 'numeric', ...(long ? {year: 'numeric', weekday: 'long'} : {})},
  ).format(new Date(value))
  const titles: Record<string, string> = {
    draft: tt('草稿','Draft'), published: tt('已發佈','Published'), new: tt('待處理','New'),
    discussion: tt('洽談中','In discussion'), proposed: tt('已提案','Proposed'), won: tt('已合作','Won'),
  }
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
    {title: editPage, description: tt('依名稱選擇頁面，再修改文字、圖片或按鈕。','Choose a page by name to change its text, images or buttons.'), href: list('pages')},
    {title: tt('更新網站資訊','Update site information'), description: tt('變更所有頁面共用的標誌、頁尾與聯絡連結。','Change the logo, footer and contact links used across the site.'), href: settingsHref},
    {title: canCreate('media') ? tt('上傳圖片','Upload an image') : mediaLabel, description: tt('把照片加入素材庫，編輯頁面時即可選用。','Add a photo to the library for use on your pages.'), href: list('media',canCreate('media'))},
    {title: tt('管理商機','Manage opportunities'), description: tt('更新合作階段、負責人與下次跟進日期。','Update the stage, owner and next follow-up date.'), href: list('opportunities')},
  ]

  function recordPanel(title: string, section: DashboardSection, href: string, empty: string) {
    return <section className="desk-panel">
      <div className="desk-panel-head"><h2>{title}</h2><Link href={href}>{tt('查看全部','View all')}</Link></div>
      {section.items.length ? <ul className="desk-records">{section.items.map(item =>
        <li key={item.id}><Link href={item.href}>
          <span className="desk-record-name">{item.title}{item.detail && <small>{item.detail}</small>}</span>
          {item.status && <span className="desk-badge" data-status={item.status}>{titles[item.status] ?? item.status}</span>}
          <time dateTime={item.date}>{formatDate(item.date)}</time>
        </Link></li>,
      )}</ul> : <p className="desk-empty">{section.total === null ? unavailable : empty}</p>}
    </section>
  }

  return <div className="marketing-desk" lang={englishUI ? 'en' : 'zh-Hant'}>
    <nav className="desk-navigation" aria-label={tt('工作台捷徑','Dashboard shortcuts')}>
      <a href="#desk-content">{tt('網站編輯','Edit website')}</a>
      <Link href={settingsHref}>{tt('網站資訊','Site settings')}</Link>
      <Link href={list('media')}>{mediaLabel}</Link>
    </nav>
    <header className="desk-hero">
      <time dateTime={new Date().toISOString()}>{formatDate(new Date().toISOString(), true)}</time>
      <h1>{tt('合作夥伴工作台','Partner workspace')}</h1>
      <p>{tt('管理網站內容，掌握合作進度與下一次跟進。','Manage website content, partner opportunities and upcoming follow-ups.')}</p>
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
          {canCreate('website-events') && <Link href={list('website-events',true)}>{tt('新增活動','New Event')}</Link>}</div>
      </section>
      <div className="desk-metrics">{metrics.map(metric => <Link href={metric.href} key={metric.label}>
        <span>{metric.label}</span><strong aria-label={metric.data.total === null ? unavailable : undefined}>{metric.data.total ?? '—'}</strong>
      </Link>)}</div>
      <div className="desk-columns"><div>
        {recordPanel(tt('最近編輯的頁面','Recently edited pages'),data.pages,list('pages'),tt('尚未建立頁面。','No pages yet.'))}
        {recordPanel(opportunityLabel,data.opportunities,list('opportunities'),tt('建立第一筆商機，開始記錄合作進度。','Create your first opportunity to track a partnership.'))}
      </div><div>
        {recordPanel(tt('優先跟進','Upcoming follow-ups'),data.upcoming,list('opportunities'),tt('目前沒有已安排的跟進事項。','No follow-ups scheduled.'))}
        {recordPanel(inquiryLabel,data.inquiries,list('inquiries'),tt('目前沒有待處理的詢問。','No new inquiries.'))}
      </div></div>
      {(!process.env.SMTP_HOST || !process.env.SMTP_FROM || !process.env.NOTIFICATION_EMAIL) &&
        <aside className="desk-notice">{tt('尚未設定通知郵件。網站仍會儲存詢問，請在收件匣查看；密碼重設亦需要郵件設定。','Email delivery is not configured. Inquiries are saved in the inbox. Password resets also require email configuration.')}</aside>}
    </div>
  </div>
}
