const arrays=new Set(['nav','social','sections','items','gallery','features','related'])
const strings=new Set(['brand','tagline','logoUrl','logoAlt','phone','email','address','mapUrl','whatsapp','copyright','title','description','excerpt','body','category','date','school','year','imageUrl','imageAlt','applyEmail','eyebrow','ctaLabel','ctaHref','href','value'])
export function normalize(value:unknown):unknown {
  if(Array.isArray(value))return value.map(normalize)
  if(value&&typeof value==='object'){
    const out=Object.fromEntries(Object.entries(value).map(([key,v])=>[key,normalize(v===null?(arrays.has(key)?[]:strings.has(key)?'':v):v)]))
    if(out.image&&typeof out.image==='object'&&'url'in out.image)out.imageUrl=out.image.url
    if(out.id!==undefined)out.id=String(out.id)
    if(typeof out.date==='string'&&out.date&&Number.isFinite(new Date(out.date).getTime()))out.date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Hong_Kong',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(out.date))
    if(Array.isArray(out.related))out.related=out.related.map(v=>v&&typeof v==='object'&&'id'in v?String(v.id):String(v))
    return out
  }
  return value
}
