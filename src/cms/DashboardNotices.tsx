import {Banner, Button} from '@payloadcms/ui'
import Link from 'next/link'

/** Small native notices supplement the existing collection-card dashboard. */
export function DashboardNotices(){
  const emailReady=Boolean(process.env.SMTP_HOST&&process.env.SMTP_FROM&&process.env.NOTIFICATION_EMAIL)
  return <div style={{marginBottom:'var(--base)'}}>
    <Button el="link" url="/admin/collections/website-events/create">New Event</Button>
    <Banner type="info">
      Edit the current website under <Link href="/admin/collections/pages">Pages</Link>. Shared header, footer and contact links are in <Link href="/admin/collections/site-settings">Site Settings</Link>. Create and manage published events under <Link href="/admin/collections/website-events">Website Events</Link>.
    </Banner>
    {!emailReady&&<Banner type="warning">
      Email delivery is not configured. Enquiries are saved, but notification and password-reset emails cannot be delivered until the SMTP sender and notification address are configured. Pending and retrying emails require the notification worker.
    </Banner>}
  </div>
}
