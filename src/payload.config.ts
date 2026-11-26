import {config as loadEnv} from 'dotenv'
loadEnv({path:'.env.local',quiet:true}); loadEnv({quiet:true})
import {buildConfig} from 'payload'
import {postgresAdapter} from '@payloadcms/db-postgres'
import {nodemailerAdapter} from '@payloadcms/email-nodemailer'
import {en} from '@payloadcms/translations/languages/en'
import {zhTw} from '@payloadcms/translations/languages/zhTw'
import sharp from 'sharp'
import path from 'node:path'
import {settings,pages,entryCollection,users,media,inquiries,categories} from './cms/schema'
import {websiteEvents} from './cms/website-events'
import {opportunities} from './cms/opportunities'
import {notifyInquiry} from './cms/notifications'
import {payloadSecret,serverURL} from './lib/runtime'
export default buildConfig({
  secret:payloadSecret(process.env),
  serverURL:serverURL(process.env),
  i18n: {
    supportedLanguages: {en, 'zh-TW': zhTw}, fallbackLanguage: 'zh-TW',
    translations: {
      en: {general: {payloadSettings: 'Preferences', adminTheme: 'Appearance', automatic: 'Use device setting'}},
      'zh-TW': {general: {payloadSettings: '偏好設定', adminTheme: '外觀', automatic: '跟隨裝置'}},
    },
  },
  admin: {
    user: 'users',
    theme: 'all',
    importMap: {baseDir: path.resolve(process.cwd(), 'src')},
    components: {
      graphics: {
        Logo: '/cms/DashboardNavigation#NoLogo',
        Icon: '/cms/DashboardNavigation#DashboardLabel',
      },
      providers: ['/cms/WorkspaceAppearance#FollowDeviceAppearance'],
      actions: ['/cms/WorkspaceLanguage#WorkspaceLanguage', '/cms/WorkspaceAppearance#WorkspaceAppearance'],
      beforeNavLinks: ['/cms/DashboardNavigation#WorkspaceLinks'],
      views: {
        dashboard: {Component: '/cms/EditorHome#EditorHome'},
        marketing: {
          path: '/marketing', exact: true, Component: '/cms/MarketingDashboard#MarketingDashboard',
          meta: {title: 'Marketing', description: '', keywords: [], openGraph: {title: 'Marketing'}},
        },
      },
    },
    livePreview: {
      collections: ['pages', 'site-settings', 'website-events', 'solutions', 'news', 'events', 'careers'],
      breakpoints: [
        {label: 'Mobile', name: 'mobile', width: 390, height: 844},
        {label: 'Tablet', name: 'tablet', width: 768, height: 1024},
        {label: 'Desktop', name: 'desktop', width: 1440, height: 900},
      ],
      url: ({data, collectionConfig, locale}) => data.id && collectionConfig
        ? `${serverURL(process.env)}/api/preview?${new URLSearchParams({collection: collectionConfig.slug, id: String(data.id), locale: locale.code})}`
        : undefined,
    },
    meta: {
      titleSuffix: '',
      icons: [],
      defaultOGImageType: 'off',
      openGraph: {siteName: '', description: ''},
    },
  },
  localization:{locales:[{label:'繁體中文',code:'zh-Hant'},{label:'English',code:'en'}],defaultLocale:'zh-Hant',fallback:false},
  db:postgresAdapter({pool:{connectionString:process.env.DATABASE_URL},push:process.env.PAYLOAD_DB_PUSH==='true',migrationDir:path.resolve(process.cwd(),'src/migrations')}),
  collections:[users,settings,pages,websiteEvents,categories,...['solutions','news','events','careers','milestones'].map(entryCollection),media,inquiries,opportunities],
  typescript:{outputFile:path.resolve(process.cwd(),'src/payload-types.ts')}, sharp,
  graphQL:{disable:true},upload:{limits:{fileSize:10*1024*1024}},
  jobs:{tasks:[notifyInquiry],access:{run:()=>false,queue:()=>false,cancel:()=>false}},
  email:process.env.SMTP_HOST ? nodemailerAdapter({defaultFromAddress:process.env.SMTP_FROM || '',defaultFromName:'Website',transportOptions:{host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT || 587),secure:process.env.SMTP_PORT==='465',auth:process.env.SMTP_USER?{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}:undefined}}) : undefined,
})
