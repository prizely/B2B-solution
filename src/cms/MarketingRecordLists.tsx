import Link from 'next/link'
import type {DashboardSection, MarketingDashboardData} from './marketing-dashboard-data'

type Props = {
  data: Pick<MarketingDashboardData, 'pages' | 'inquiries' | 'upcoming' | 'opportunities'>
  list: (slug: 'pages' | 'opportunities' | 'inquiries') => string
  englishUI: boolean
  now: Date
}

export function MarketingRecordLists({data, list, englishUI, now}: Props) {
  const tt = (zh: string, en: string) => englishUI ? en : zh
  const language = englishUI ? 'en-GB' : 'zh-TW'
  const timeZone = 'Asia/Taipei'
  const recordDate = new Intl.DateTimeFormat(language, {timeZone, dateStyle: 'medium'})
  const today = recordDate.format(now)
  const titles: Record<string, string> = {
    draft: tt('草稿','Draft'), published: tt('已發佈','Published'),
    discussion: tt('洽談中','In discussion'), proposed: tt('已提案','Proposal sent'), won: tt('已合作','Won'),
  }
  const unavailable = tt('暫時無法讀取資料','Records are temporarily unavailable')
  const followupsLink = list('opportunities') + '&sort=due&where[due][exists]=true&where[followup][exists]=true&where[followup][not_equals]='
  const panels: {key: string; title: string; section: DashboardSection; href: string; action: string;
    nameColumn: string; statusColumn?: string; dateColumn: string; empty: string}[] = [
    {key: 'inquiries', title: tt('待處理詢問','New inquiries'), section: data.inquiries, href: list('inquiries'),
      action: tt('開啟收件匣','Open inbox'), nameColumn: tt('寄件人','From'), dateColumn: tt('收到日期','Received'),
      empty: tt('目前沒有待處理的詢問。','No new inquiries.')},
    {key: 'followups', title: tt('待跟進事項','Scheduled follow-ups'), section: data.upcoming, href: followupsLink,
      action: tt('查看所有跟進事項','All follow-ups'), nameColumn: tt('下一步','Next action'), dateColumn: tt('跟進日期','Due date'),
      empty: tt('目前沒有已安排的跟進事項。','No follow-ups scheduled.')},
    {key: 'pages', title: tt('最近編輯的頁面','Recently edited pages'), section: data.pages, href: list('pages'),
      action: tt('所有頁面','All pages'), nameColumn: tt('頁面','Page'), statusColumn: tt('狀態','Status'), dateColumn: tt('上次編輯','Last edited'),
      empty: tt('尚未建立頁面。','No pages yet.')},
    {key: 'opportunities', title: tt('近期更新的商機','Recent opportunities'), section: data.opportunities, href: list('opportunities'),
      action: tt('所有商機','All opportunities'), nameColumn: tt('機構','Organization'), statusColumn: tt('合作階段','Stage'), dateColumn: tt('上次更新','Updated'),
      empty: tt('尚未建立合作商機。','No opportunities yet.')},
  ]

  return <div className="desk-worklists">{panels.map(panel =>
    <section className="desk-panel" key={panel.key} aria-labelledby={'desk-' + panel.key}>
      <div className="desk-panel-head"><h2 id={'desk-' + panel.key}>{panel.title}</h2><Link href={panel.href}>{panel.action}</Link></div>
      {panel.section.items.length ? <table className="desk-record-table" aria-labelledby={'desk-' + panel.key}>
        <thead><tr><th scope="col">{panel.nameColumn}</th>{panel.statusColumn && <th scope="col">{panel.statusColumn}</th>}
          <th scope="col">{panel.dateColumn}</th></tr></thead>
        <tbody>{panel.section.items.map(item => {
          const date = new Date(item.date)
          const formatted = Number.isNaN(date.getTime()) ? undefined : recordDate.format(date)
          const due = panel.key === 'followups'
          return <tr key={item.id}>
            <th scope="row"><Link href={item.href}>{item.title}</Link>{item.detail && <small>{item.detail}</small>}</th>
            {panel.statusColumn && <td>{item.status && titles[item.status]
              ? <span className="desk-badge" data-status={item.status}>{titles[item.status]}</span> : tt('未指定','Not specified')}</td>}
            <td>{formatted ? <time dateTime={item.date}>{formatted}</time> : tt('未設定日期','No date set')}
              {due && formatted === today && <small>{tt('今天到期','Due today')}</small>}
              {due && formatted !== today && date < now && <small>{tt('已逾期','Overdue')}</small>}</td>
          </tr>
        })}</tbody>
      </table> : <p className="desk-empty">{panel.section.total === null ? unavailable : panel.empty}</p>}
    </section>)}</div>
}
