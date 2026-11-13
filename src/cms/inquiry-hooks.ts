import type {CollectionAfterChangeHook, CollectionBeforeChangeHook} from 'payload'

export const prepareInquiryNotification: CollectionBeforeChangeHook = async ({
  data, originalDoc, operation, req,
}) => {
  if (operation === 'create') {
    return {...data, notificationStatus: 'pending', notificationError: null, retryNotification: false}
  }

  const retryRequested = data.retryNotification === true
  // Payload merges original values before this hook. Exclude them from the
  // write so an admin saving notes cannot overwrite a newer worker update.
  delete data.notificationStatus
  delete data.notificationError
  data.retryNotification = false

  if (!retryRequested || originalDoc?.notificationStatus !== 'failed') return data

  // A single UPDATE ... WHERE claim also handles concurrent saves from two
  // admins. Sharing req keeps this claim, the queue insert and notes atomic.
  const claimed = await req.payload.db.updateOne({
    collection: 'inquiries',
    where: {and: [
      {id: {equals: originalDoc.id}},
      {notificationStatus: {equals: 'failed'}},
    ]},
    options: {atomic: true},
    data: {notificationStatus: 'pending', notificationError: null, retryNotification: false},
    req,
  })

  if (claimed) {
    await req.payload.jobs.queue({task: 'notify-inquiry', input: {inquiryId: String(originalDoc.id)}, req})
  }
  return data
}

export const queueCreatedInquiryNotification: CollectionAfterChangeHook = async ({doc, operation, req}) => {
  if (operation === 'create') {
    // Let queue errors propagate: Payload rolls back the inquiry and job
    // together using the transaction carried by the original request.
    await req.payload.jobs.queue({task: 'notify-inquiry', input: {inquiryId: String(doc.id)}, req})
  }
  return doc
}
