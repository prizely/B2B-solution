import {parseHTML} from 'linkedom'
import {validHref} from '../model'
import {hasReferenceEditorTokens,referenceEditorToken,validateReferenceEditor,type ReferenceEdit,type ReferenceEditorValue} from './editing'

const settingPlaceholder=/\{\{(?:logoUrl|brand|copyright)\}\}/
const excluded=new Set(['script','style','meta','link','svg','noscript','template','title'])
const cssAsset=/\.css(?:[?#]|$)/i
const compact=(value:string)=>value.replace(/\s+/g,' ').trim()
const preview=(value:string)=>compact(value).slice(0,85)

function context(element:Element){
  const group=element.closest('section,header,footer,nav')
  const name=group?.getAttribute('class')?.split(/\s+/).find(Boolean)||group?.localName||'Page'
  const readable=name.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]+/g,' ').replace(/\bBox\b/g,'').trim()
  const device=element.closest('.mobile-asset')?'Mobile':element.closest('.web-asset')?'Desktop':''
  return [readable.charAt(0).toUpperCase()+readable.slice(1),device].filter(Boolean).join(' / ')
}

/**
 * Run during import or the first CMS save, never in a browser bundle. Layout
 * nodes remain in place; only their individual content values become tokens.
 * Persist the returned markup and content together.
 */
export function bindReferenceEditor(markup:string,namespace='page',existingContent?:ReferenceEditorValue):{markup:string;content:ReferenceEditorValue}{
  if(hasReferenceEditorTokens(markup)){
    if(!existingContent)throw new Error('This reference layout is already bound. Retain its existing editor content when saving.')
    const validation=validateReferenceEditor(existingContent,markup)
    if(validation!==true)throw new Error(validation)
    return {markup,content:existingContent}
  }
  if(!/^[A-Za-z0-9_-]{1,160}$/.test(namespace))throw new Error('Reference editor namespaces must use 1-160 letters, numbers, underscores or hyphens.')
  const {document}=parseHTML(markup)
  const entries:ReferenceEdit[]=[]
  const patches:(()=>void)[]=[]
  const add=(kind:ReferenceEdit['kind'],element:Element,value:string,description:string,sample=value)=>{
    const key=`${namespace}:${kind}-${entries.length+1}`
    const label=`${context(element)} / ${description} ${entries.length+1}${preview(sample)?`: ${preview(sample)}`:''}`.slice(0,300)
    const entry:ReferenceEdit={key,kind,label,value}
    entries.push(entry)
    return entry
  }
  const visit=(node:Node)=>{
    if(node.nodeType===3){
      const text=node.textContent||''
      const value=text.trim()
      if(!value||settingPlaceholder.test(text))return
      const parent=node.parentElement
      if(!parent)return
      const entry=add('text',parent,value,parent.closest('a')?'Link text':'Text')
      const leading=text.match(/^\s*/u)?.[0]||'',trailing=text.match(/\s*$/u)?.[0]||''
      patches.push(()=>{node.textContent=leading+referenceEditorToken(entry.key)+trailing})
      return
    }
    if(node.nodeType===1){
      const element=node as Element
      if(excluded.has(element.localName.toLowerCase()))return
      const emptyTextLabel=element.getAttribute('data-editable-text')
      if(emptyTextLabel && !element.childNodes.length){
        const entry=add('text',element,'',emptyTextLabel)
        patches.push(()=>{element.textContent=referenceEditorToken(entry.key)})
      }
      if(element.localName==='img'){
        const value=element.getAttribute('src')
        if(value!==null&&!settingPlaceholder.test(value)&&!cssAsset.test(value)){
          const heading=element.closest('section')?.querySelector('.sectionTitle,.mainTitle,.titleStyle1,.tt-header,h1,h2,h3')?.textContent
          const entry=add('image',element,value,'Image',element.getAttribute('alt')||element.getAttribute('title')||heading||value)
          patches.push(()=>element.setAttribute('src',referenceEditorToken(entry.key)))
          for(const slot of ['alt','title'] as const){
            const attribute=element.getAttribute(slot)||''
            if(settingPlaceholder.test(attribute))continue
            entry[slot]=attribute
            patches.push(()=>element.setAttribute(slot,referenceEditorToken(entry.key,slot)))
          }
        }
      }
      if(element.localName==='a'){
        const value=element.getAttribute('href')
        if(value!==null&&validHref(value)&&!settingPlaceholder.test(value)&&!/^\s*(?:#|javascript:)/i.test(value)&&!cssAsset.test(value)){
          const entry=add('link',element,value,`Link${preview(element.textContent||'')?` (${preview(element.textContent||'')})`:''}`)
          patches.push(()=>element.setAttribute('href',referenceEditorToken(entry.key)))
        }
      }
    }
    for(const child of [...node.childNodes])visit(child)
  }
  visit(document)
  for(const patch of patches)patch()
  const content:ReferenceEditorValue={version:1,entries}
  const bound=document.toString()
  const validation=validateReferenceEditor(content,bound)
  if(validation!==true)throw new Error(validation)
  return {markup:bound,content}
}
