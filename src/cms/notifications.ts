import type {PayloadRequest, TaskConfig} from 'payload'
import {serverURL} from '../lib/runtime'

export const notificationRetries = 3

/** Use a conditional database update so a late failure cannot overwrite sent. */
async function updateNotification(
  req: PayloadRequest,
  inquiryId: number | string,
  data: Record<string, unknown>,
) {
  return req.payload.db.updateOne({
    collection: 'inquiries',
    where: {and: [
      {id: {equals: inquiryId}},
      {notificationStatus: {not_equals: 'sent'}},
    ]},
    options: {atomic: true},
    data: {...data, retryNotification: false},
    req,
  })
}

export const notifyInquiry: TaskConfig<{
  input: {inquiryId: string}
  output: Record<string, never>
}> = {
  slug: 'notify-inquiry',
  inputSchema: [{name: 'inquiryId', type: 'text', required: true}],
  retries: notificationRetries,
  onFail: async ({job, req, taskStatus}) => {
    // Payload 3.93 calls onFail before adding the current failed task log.
    // Three retries therefore mean four attempts, with previous counts 0–3.
    const exhausted = (taskStatus?.totalTried ?? 0) >= notificationRetries
    await updateNotification(req, String((job.input as {inquiryId: string}).inquiryId), {
      notificationStatus: exhausted ? 'failed' : 'retrying',
    })
  },
  handler: async ({input, req}) => {
    const inquiry = await req.payload.findByID({
      collection: 'inquiries',
      id: input.inquiryId,
      overrideAccess: true,
      req,
    })
    if (inquiry.notificationStatus === 'sent') {
      // Clean up an old queued retry without delivering the same email again.
      if (inquiry.retryNotification) {
        await req.payload.db.updateOne({
          collection: 'inquiries',
          where: {and: [{id: {equals: inquiry.id}}, {notificationStatus: {equals: 'sent'}}]},
          options: {atomic: true},
          data: {retryNotification: false},
          req,
        })
      }
      return {output: {}}
    }

    if (!process.env.SMTP_HOST || !process.env.NOTIFICATION_EMAIL) {
      const message = 'Email notification is not configured. Set SMTP_HOST and NOTIFICATION_EMAIL.'
      await updateNotification(req, inquiry.id, {notificationError: message})
      throw new Error(message)
    }

    try {
      await req.payload.sendEmail({
        to: process.env.NOTIFICATION_EMAIL,
        subject: 'New website inquiry',
        text: `A new inquiry is waiting in the dashboard.\nOrganisation: ${inquiry.organisation}\n${serverURL(process.env)}/admin/collections/inquiries/${inquiry.id}`,
      })
    } catch (error) {
      // SMTP errors may include authentication details; keep the admin field safe.
      await updateNotification(req, inquiry.id, {
        notificationError: 'Email delivery failed. Check SMTP settings and the notification job log.',
      })
      throw error
    }

    await updateNotification(req, inquiry.id, {
      notificationStatus: 'sent',
      notificationError: null,
    })
    return {output: {}}
  },
}
