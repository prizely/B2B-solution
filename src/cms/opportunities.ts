import {ValidationError, type CollectionBeforeChangeHook, type CollectionConfig} from 'payload'
import {adminOnly} from './schema'
import {adminText} from './admin-language'

const validateFollowup: CollectionBeforeChangeHook = ({data, originalDoc, req}) => {
  const followup = data.followup === undefined ? originalDoc?.followup : data.followup
  const due = data.due === undefined ? originalDoc?.due : data.due
  const hasFollowup = typeof followup === 'string' && Boolean(followup.trim())
  if (hasFollowup !== Boolean(due)) {
    throw new ValidationError({collection: 'opportunities', errors: [{
      path: hasFollowup ? 'due' : 'followup',
      message: hasFollowup
        ? (req.i18n.language === 'en' ? 'Choose a date for this follow-up.' : '請選擇跟進日期。')
        : (req.i18n.language === 'en' ? 'Enter the next action for this date.' : '請輸入跟進事項。'),
    }]})
  }
  if (typeof data.followup === 'string') data.followup = data.followup.trim() || null
  return data
}

export const opportunities: CollectionConfig = {
  slug: 'opportunities',
  labels: {singular: adminText('Opportunity','合作商機'), plural: adminText('Opportunities','合作商機')},
  admin: {
    group: adminText('Marketing','行銷工作台'),
    hideAPIURL: true,
    useAsTitle: 'company',
    defaultColumns: ['company', 'stage', 'followup', 'due', 'owner'],
    listSearchableFields: ['company', 'followup'],
  },
  access: {create: adminOnly, read: adminOnly, update: adminOnly, delete: adminOnly},
  hooks: {beforeChange: [validateFollowup]},
  fields: [
    {name: 'company', label: adminText('Organization name','機構名稱'), type: 'text', required: true, maxLength: 100},
    {name: 'segment', label: adminText('Organization type','機構類型'), type: 'select', required: true, defaultValue: 'business', options: [
      {label: adminText('Business customer','企業客戶'), value: 'business'}, {label: adminText('Reseller','經銷夥伴'), value: 'reseller'},
      {label: adminText('Service provider','服務機構'), value: 'services'}, {label: adminText('Other','其他'), value: 'other'},
    ]},
    {name: 'solution', label: adminText('Offering','產品方案'), type: 'select', required: true, defaultValue: 'procurement', options: [
      {label: adminText('Product procurement','產品採購'), value: 'procurement'}, {label: adminText('Software licensing','軟體授權'), value: 'licensing'},
      {label: adminText('Professional services','專業服務'), value: 'professional-services'},
    ]},
    {name: 'stage', label: adminText('Stage','合作階段'), type: 'select', required: true, index: true, defaultValue: 'discussion', options: [
      {label: adminText('In discussion','洽談中'), value: 'discussion'}, {label: adminText('Proposal sent','已提案'), value: 'proposed'}, {label: adminText('Won','已合作'), value: 'won'},
    ]},
    {name: 'owner', label: adminText('Owner','負責人'), type: 'relationship', relationTo: 'users', required: true, defaultValue: ({user}) => user?.id},
    {name: 'followup', label: adminText('Next action','下次跟進事項'), type: 'text', maxLength: 160,
      admin: {description:adminText('Enter an action and its date to add it to the dashboard. Clear both when finished.','輸入事項及日期後，工作台會顯示提醒。完成後清除這兩欄。')}},
    {name: 'due', label: adminText('Follow-up date','跟進日期'), type: 'date', index: true, admin: {date: {pickerAppearance: 'dayOnly'}}},
  ],
}
