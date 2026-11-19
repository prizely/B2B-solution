import sanitizeHtml from 'sanitize-html'

// Editable reference markup can describe presentation, never execute scripts or submit elsewhere.
export function safeReferenceMarkup(markup:string){
  return sanitizeHtml(markup,{
    allowedTags:[...sanitizeHtml.defaults.allowedTags,'img','picture','source','iframe','button','input','select','option','textarea','label','form','video','span'],
    allowedAttributes:{'*':['class','id','style','title','role','aria-*','data-*','tabindex'],a:['href','target','rel'],img:['src','alt','width','height','loading'],iframe:['src','width','height','allow','allowfullscreen','frameborder','title'],button:['type','disabled','name','value'],input:['name','type','value','placeholder','required','checked','disabled','autocomplete'],select:['name','required'],option:['value','selected'],textarea:['name','rows','placeholder','required'],label:['for'],video:['src','poster','controls'],source:['src','type','media']},
    allowedSchemes:['http','https','mailto','tel'],
    allowedIframeHostnames:['www.youtube.com','www.youtube-nocookie.com','www.google.com','maps.google.com'],
    parseStyleAttributes:false,
    exclusiveFilter: frame => frame.tag === 'img' && !frame.attribs.src?.trim(),
    transformTags:{a:sanitizeHtml.simpleTransform('a',{rel:'noopener noreferrer'}),form:sanitizeHtml.simpleTransform('form',{'data-local-form':'true'})},
  })
}
