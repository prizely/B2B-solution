import {sql,type MigrateUpArgs} from '@payloadcms/db-postgres'
import {preparePageContent,prepareSharedContent} from '../../cms/reference-content'
import {applyReferenceEditor,type ReferenceEditorValue} from '../../content/reference/editing'

type Database=MigrateUpArgs['db']
type Row=Record<string,unknown>&{id:number;_parent_id:number;_locale:string}
const separator='<!--migration-reference-part-9bd24-->'

/** Convert published rows and version history in the migration transaction. */
export async function migrateReferenceData(db:Database,direction:'bind'|'unbind'){
  for(const versions of [false,true]){
    const localeTable=versions?'_pages_v_locales':'pages_locales'
    const sectionTable=versions?'_pages_v_version_sections':'pages_sections'
    const column=versions?'version_reference_content':'reference_content'
    const localeRows=(await db.execute(sql`SELECT * FROM ${sql.identifier(localeTable)} ORDER BY id`)).rows as Row[]
    for(const row of localeRows){
      const sections=(await db.execute(sql`SELECT * FROM ${sql.identifier(sectionTable)} WHERE _parent_id=${row._parent_id} AND _locale=${row._locale} ORDER BY _order`)).rows as Row[]
      if(!sections.some(section=>section.eyebrow==='trumptech-reference'))continue
      let bodies:string[],content:unknown
      if(direction==='bind'){
        const prepared=preparePageContent({sections,referenceContent:row[column]},row._locale)
        bodies=(prepared.sections as Row[]).map(section=>String(section.body||''))
        content=prepared.referenceContent
      }else{
        if(!row[column])continue
        bodies=applyReferenceEditor(sections.map(section=>String(section.body||'')).join(separator),row[column] as ReferenceEditorValue).split(separator)
        content=null
      }
      for(const [index,section] of sections.entries()){
        if(section.eyebrow==='trumptech-reference')await db.execute(sql`UPDATE ${sql.identifier(sectionTable)} SET body=${bodies[index]} WHERE id=${section.id}`)
      }
      await db.execute(sql`UPDATE ${sql.identifier(localeTable)} SET ${sql.identifier(column)}=${JSON.stringify(content)}::jsonb WHERE id=${row.id}`)
    }
  }
  for(const versions of [false,true]){
    const table=versions?'_site_settings_v_locales':'site_settings_locales'
    const uiColumn=versions?'version_ui':'ui',contentColumn=versions?'version_reference_content':'reference_content'
    const rows=(await db.execute(sql`SELECT * FROM ${sql.identifier(table)} ORDER BY id`)).rows as Row[]
    for(const row of rows){
      const ui=row[uiColumn] as Record<string,string>|null
      if(!ui||ui.referenceMode!=='true')continue
      let preparedUI:unknown,content:unknown
      if(direction==='bind'){
        const prepared=prepareSharedContent({ui,referenceContent:row[contentColumn]},row._locale)
        preparedUI=prepared.ui;content=prepared.referenceContent
      }else{
        if(!row[contentColumn])continue
        const keys=['referenceHeader','referenceFooter','referenceWidgets']
        const parts=applyReferenceEditor(keys.map(key=>ui[key]||'').join(separator),row[contentColumn] as ReferenceEditorValue).split(separator)
        const alt=String(row[versions?'version_logo_alt':'logo_alt']||row[versions?'version_brand':'brand']||'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
        preparedUI={...ui,...Object.fromEntries(keys.map((key,index)=>[key,parts[index].replaceAll('{{homeUrl}}',`/${row._locale}`).replaceAll('{{alternateUrl}}',row._locale==='en'?'/zh-Hant':'/en').replaceAll('{{logoAlt}}',alt)]))}
        content=null
      }
      await db.execute(sql`UPDATE ${sql.identifier(table)} SET ${sql.identifier(uiColumn)}=${JSON.stringify(preparedUI)}::jsonb,${sql.identifier(contentColumn)}=${JSON.stringify(content)}::jsonb WHERE id=${row.id}`)
    }
  }
}
