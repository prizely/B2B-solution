import type {TaskConfig} from 'payload'
import {serverURL} from '../lib/runtime'
export const notifyInquiry:TaskConfig<{input:{inquiryId:string};output:Record<string,never>}>={slug:'notify-inquiry',inputSchema:[{name:'inquiryId',type:'text',required:true}],retries:3,
  onFail:async({job,req})=>{await req.payload.update({collection:'inquiries',id:String((job.input as {inquiryId:string}).inquiryId),data:{notificationStatus:'failed',retryNotification:false},overrideAccess:true})},
  handler:async({input,req})=>{
    const inquiry=await req.payload.findByID({collection:'inquiries',id:String(input.inquiryId),overrideAccess:true})
    if(inquiry.notificationStatus==='sent') return {output:{}}
    if(!process.env.SMTP_HOST || !process.env.NOTIFICATION_EMAIL) throw new Error('SMTP notification is not configured')
    await req.payload.sendEmail({to:process.env.NOTIFICATION_EMAIL,subject:'New website inquiry',text:`A new inquiry is waiting in the dashboard.\nOrganisation: ${inquiry.organisation}\n${serverURL(process.env)}/admin/collections/inquiries/${inquiry.id}`})
    await req.payload.update({collection:'inquiries',id:inquiry.id,data:{notificationStatus:'sent',retryNotification:false},overrideAccess:true})
    return {output:{}}
  }
}
