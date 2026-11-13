import {config as loadEnv} from 'dotenv'
loadEnv({path:'.env.local',quiet:true}); loadEnv({quiet:true})
import {buildConfig} from 'payload'
import {postgresAdapter} from '@payloadcms/db-postgres'
import {nodemailerAdapter} from '@payloadcms/email-nodemailer'
import sharp from 'sharp'
import path from 'node:path'
import {settings,pages,entryCollection,users,media,inquiries,categories} from './cms/schema'
import {notifyInquiry} from './cms/notifications'
import {payloadSecret,serverURL} from './lib/runtime'
export default buildConfig({
  secret:payloadSecret(process.env),
  serverURL:serverURL(process.env),
  admin:{user:'users',importMap:{baseDir:path.resolve(process.cwd(),'src')},components:{beforeDashboard:['/cms/DashboardNotices#DashboardNotices']},livePreview:{collections:['pages','solutions','news','events','careers'],url:({data,collectionConfig,locale})=>`${serverURL(process.env)}/api/preview?collection=${collectionConfig?.slug}&id=${data.id}&locale=${locale.code}`},meta:{titleSuffix:' | Content Studio'}},
  localization:{locales:[{label:'繁體中文',code:'zh-Hant'},{label:'English',code:'en'}],defaultLocale:'zh-Hant',fallback:false},
  db:postgresAdapter({pool:{connectionString:process.env.DATABASE_URL},push:process.env.PAYLOAD_DB_PUSH==='true',migrationDir:path.resolve(process.cwd(),'src/migrations')}),
  collections:[users,settings,pages,categories,...['solutions','news','events','careers','milestones'].map(entryCollection),media,inquiries],
  typescript:{outputFile:path.resolve(process.cwd(),'src/payload-types.ts')}, sharp,
  graphQL:{disable:true},upload:{limits:{fileSize:10*1024*1024}},
  jobs:{tasks:[notifyInquiry],access:{run:()=>false,queue:()=>false,cancel:()=>false}},
  email:process.env.SMTP_HOST ? nodemailerAdapter({defaultFromAddress:process.env.SMTP_FROM || '',defaultFromName:'Website',transportOptions:{host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT || 587),secure:process.env.SMTP_PORT==='465',auth:process.env.SMTP_USER?{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}:undefined}}) : undefined,
})
