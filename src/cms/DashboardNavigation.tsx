import type {PayloadRequest, ServerProps} from 'payload'

export function NoLogo() {
  return null
}

export function DashboardLabel({i18n}: Pick<PayloadRequest, 'i18n'>) {
  return <span>{i18n.t('general:dashboard')}</span>
}

export function WorkspaceLinks({i18n, locale, payload, user}: ServerProps) {
  if (!user) return null
  const english = i18n.language === 'en'
  const admin = payload.config.routes.admin
  const query = '?locale=' + (locale?.code === 'en' ? 'en' : 'zh-Hant')
  return <div className="workspace-links">
    <a href={admin + query}>{english ? 'Website editor' : '網站編輯器'}</a>
    <a href={admin + '/marketing' + query}>{english ? 'Marketing workspace' : '行銷工作台'}</a>
  </div>
}
