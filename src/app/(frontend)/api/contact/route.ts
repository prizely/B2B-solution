import {NextResponse} from 'next/server'
import {draftMode} from 'next/headers'
import {getPayload} from 'payload'
import config from '@payload-config'
import {contactSchema,allowedOrigin,sameSubmission} from '@/lib/contact'
import {serverURL} from '@/lib/runtime'
export async function POST(request:Request){
  if(process.env.TEMPLATE_MODE==='true')return NextResponse.json({error:'Template mode does not save inquiries.'},{status:503})
  const origin=serverURL(process.env)
  if(!allowedOrigin(request.headers.get('origin'),origin))return NextResponse.json({error:'Invalid origin'},{status:403})
  if(Number(request.headers.get('content-length')||0)>20000)return NextResponse.json({error:'Request too large'},{status:413})
  let raw:unknown;try{const text=await request.text();if(text.length>20000)return NextResponse.json({error:'Request too large'},{status:413});raw=JSON.parse(text)}catch{return NextResponse.json({error:'Invalid JSON'},{status:400})}
  const parsed=contactSchema.safeParse(raw);if(!parsed.success)return NextResponse.json({error:'Invalid inquiry'},{status:400})
  // A preview cookie may have been set in another tab since this form rendered.
  if ((await draftMode()).isEnabled) return NextResponse.json({ok: true, preview: true})
  const {website:ignored,...data}=parsed.data;void ignored
  try{
    const payload=await getPayload({config})
    const duplicate=await payload.find({collection:'inquiries',where:{submissionId:{equals:data.submissionId}},limit:1,overrideAccess:true,depth:0})
    if(duplicate.docs[0])return NextResponse.json(sameSubmission(duplicate.docs[0] as unknown as Record<string,unknown>,data)?{ok:true}:{error:'Submission conflict'},{status:sameSubmission(duplicate.docs[0] as unknown as Record<string,unknown>,data)?200:409})
    const recent=await payload.count({collection:'inquiries',where:{and:[{email:{equals:data.email}},{createdAt:{greater_than:new Date(Date.now()-10*60*1000).toISOString()}}]},overrideAccess:true})
    if(recent.totalDocs>=5)return NextResponse.json({error:'Please try again later'},{status:429,headers:{'Retry-After':'600'}})
    if(data.solution){const solution=await payload.findByID({collection:'solutions',id:Number(data.solution),overrideAccess:false,depth:0});if(!solution)return NextResponse.json({error:'Invalid solution'},{status:400})}
    try{await payload.create({collection:'inquiries',overrideAccess:true,data:{...data,solution:data.solution?Number(data.solution):undefined}})}catch(error){const retry=await payload.find({collection:'inquiries',where:{submissionId:{equals:data.submissionId}},limit:1,depth:0,overrideAccess:true});if(!retry.docs[0]||!sameSubmission(retry.docs[0] as unknown as Record<string,unknown>,data))throw error}
    return NextResponse.json({ok:true},{status:201})
  }catch(error){console.error('Inquiry persistence failed',error instanceof Error?error.name:'Unknown error');return NextResponse.json({error:'Unable to save inquiry'},{status:503})}
}
