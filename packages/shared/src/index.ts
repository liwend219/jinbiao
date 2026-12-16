export const contentSections = [
  { key: 'news', title: '新闻公告' },
  { key: 'updates', title: '最新消息' },
  { key: 'company-news', title: '公司动态' },
  { key: 'tenders', title: '招标信息' },
  { key: 'policies', title: '政策法规' },
  { key: 'showcase', title: '企业风采' },
] as const

export const publicContentSections = contentSections.filter(section => section.key !== 'showcase')

export type ContentCategory = (typeof contentSections)[number]['key']
export type PublishStatus = 'draft' | 'pending' | 'published' | 'offline'
export interface ContentSummary {
  id: string
  title: string
  category: ContentCategory
  publishedAt: string | null
  status: PublishStatus
}
export interface Attachment { id: string; name: string; url: string; size: number }
export interface ContentDetail extends ContentSummary {
  summary: string
  body: string
  attachments: Attachment[]
}
export interface PaginatedResult<T> { items: T[]; total: number; page: number; pageSize: number }
export const tenderTypes = ['招标公告', '答疑澄清', '评标结果公示', '中标结果公告'] as const
export type TenderType = (typeof tenderTypes)[number]
export function isTenderType(value: unknown): value is TenderType {
  return typeof value === 'string' && (tenderTypes as readonly string[]).includes(value)
}
// Retain old category links while using the current four categories everywhere.
export function normalizeTenderType(value: unknown): TenderType | undefined {
  if (isTenderType(value)) return value
  const aliases: Record<string, TenderType> = {
    '招标预公告': '招标公告', '项目招标': '招标公告', '其他公告': '招标公告',
    '澄清答疑': '答疑澄清', '变更公告': '答疑澄清', '补充公告': '答疑澄清', '答疑公告': '答疑澄清',
    '招标/预审公告': '招标公告', '采购公告': '招标公告',
    '中标公示': '中标结果公告', '成交结果公告': '中标结果公告', '中标候选人公示': '评标结果公示',
  }
  return typeof value === 'string' && Object.hasOwn(aliases, value) ? aliases[value] : undefined
}
export function tenderHref(type: TenderType) { return `/tenders?type=${encodeURIComponent(type)}` }
export interface SiteNavigationItem { path: string; title: string; children?: { path: string; title: string }[] }
export const siteNavigation: SiteNavigationItem[] = [
  { path: '/', title: '首页' },
  { path: '/about', title: '公司概况' },
  { path: '/qualifications', title: '公司资质' },
  { path: '/tenders', title: '招标信息', children: tenderTypes.map(type => ({ path: tenderHref(type), title: type })) },
  { path: '/policies', title: '政策法规' },
  { path: '/showcase', title: '企业风采' },
  { path: '/contact', title: '联系我们' },
]

export const cmsSections = [
  ...contentSections,
  { key: 'company', title: '公司概况' },
  { key: 'qualifications', title: '公司资质' },
  { key: 'contact', title: '联系我们' },
] as const
export type CmsCategory = (typeof cmsSections)[number]['key']
export interface CmsContent {
  id: string
  category: CmsCategory
  title: string
  date: string
  type: string
  scope: string
  summary: string
  body: string
  image: string
  attachments: Attachment[]
  fields: Record<string, string>
  sort: number
  version: number
  status: 'draft' | 'published' | 'offline'
  hasChanges: boolean
  updatedAt: string
}
export interface PortalArticle extends CmsContent { paragraphs: string[] }
export interface SiteSettings { siteName: string; description: string; registration: string; logo: string }

export type AdminRole = 'super_admin' | 'admin'
export interface AdminSession { id: string; username: string; role: AdminRole }
export interface AdminAccount extends AdminSession { createdAt: string }

export type Visibility = Record<string, boolean>
export const visibilityOptions = [
  ...cmsSections.map(item => ({ key: `module.${item.key}`, title: item.title, group: '栏目', defaultOn: item.key !== 'showcase', description: '控制栏目入口、内容配置和官网列表、详情及搜索结果' })),
  ...tenderTypes.map(type => ({ key: `tender.${type}`, title: type, group: '招标分类', defaultOn: true, description: '需同时开启招标信息栏目' })),
  ...[
    ['headline', '最新消息横条'], ['carousel', '企业视点轮播'], ['news', '资讯分类区'], ['shortcuts', '快捷入口'],
    ['tenders', '招标信息区'], ['policies', '政策法规区'], ['company', '公司概况入口'], ['values', '招标宣传横幅'],
    ['contact', '联系横幅'], ['showcase', '企业风采区'],
  ].map(([key, title]) => ({ key: `home.${key}`, title: title!, group: '首页区块', defaultOn: key !== 'showcase', description: '首页展示开关；关联栏目关闭时该区块也不展示' })),
  ...[['logo', '网站 Logo'], ['siteName', '网站名称'], ['description', '页脚说明'], ['registration', '备案信息'], ['tagline', '页眉宣传语'], ['search', '站内搜索']].map(([key, title]) => ({ key: `site.${key}`, title: title!, group: '网站基础', defaultOn: true, description: key === 'logo' ? '开启且已上传图片时才展示，不使用默认图片' : '关闭后不需配置，官网不展示' })),
  ...[['title', '内容标题'], ['date', '发布日期'], ['type', '内容类型标签'], ['scope', '项目类别'], ['sort', '排序权重'], ['summary', '内容摘要'], ['image', '封面 / 证书图片'], ['body', '正文'], ['attachments', '附件']].map(([key, title]) => ({ key: `content.${key}`, title: title!, group: '内容字段', defaultOn: true, description: key === 'type' ? '控制普通内容的类型配置和官网类型标签；招标分类仍用于栏目归类' : '对全部内容栏目生效；关闭后保留已存数据' })),
  ...[['phone', '联系电话'], ['email', '联系邮箱'], ['address', '办公地址'], ['hours', '办公时间']].map(([key, title]) => ({ key: `contact.${key}`, title: title!, group: '联系字段', defaultOn: true, description: '关闭后编辑表单与官网均不展示该字段' })),
  ...[['name', '企业名称'], ['creditCode', '统一社会信用代码'], ['address', '注册地址'], ['businessScope', '经营范围']].map(([key, title]) => ({ key: `company.${key}`, title: title!, group: '企业字段', defaultOn: true, description: '控制公司概况中的配置及公司资质页的基本信息' })),
]
export const defaultVisibility: Visibility = Object.fromEntries(visibilityOptions.map(option => [option.key, option.defaultOn]))
export function normalizeVisibility(value: unknown): Visibility {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
  return Object.fromEntries(visibilityOptions.map(option => [option.key, typeof source[option.key] === 'boolean' ? source[option.key] as boolean : option.defaultOn]))
}
export function isVisible(visibility: Visibility, key: string): boolean { return visibility[key] ?? defaultVisibility[key] ?? false }
export function categoryVisible(visibility: Visibility, category: string, type?: string) {
  return isVisible(visibility, `module.${category}`) && (category !== 'tenders' || tenderTypes.some(item => isVisible(visibility, `tender.${item}`)) && (!isTenderType(type) || isVisible(visibility, `tender.${type}`)))
}
export function pathVisible(visibility: Visibility, path: string) {
  const [pathname, query] = path.split('?')
  const section = pathname!.split('/')[1] || ''
  if (section === 'search') return isVisible(visibility, 'site.search')
  const category = section === 'about' ? 'company' : section
  if (!cmsSections.some(item => item.key === category)) return true
  return categoryVisible(visibility, category, new URLSearchParams(query).get('type') || undefined)
}
export function visibleRecord(record: CmsContent, visibility: Visibility): CmsContent {
  const fields = Object.fromEntries(Object.entries(record.fields).filter(([key]) =>
    !['company', 'contact'].includes(record.category) || isVisible(visibility, `${record.category}.${key}`)))
  return { ...record, fields,
    title: isVisible(visibility, 'content.title') ? record.title : '',
    date: isVisible(visibility, 'content.date') ? record.date : '',
    type: record.category === 'tenders' || isVisible(visibility, 'content.type') ? record.type : '',
    scope: isVisible(visibility, 'content.scope') ? record.scope : '',
    sort: isVisible(visibility, 'content.sort') ? record.sort : 0,
    summary: isVisible(visibility, 'content.summary') ? record.summary : '',
    image: isVisible(visibility, 'content.image') ? record.image : '',
    body: isVisible(visibility, 'content.body') ? record.body : '',
    attachments: isVisible(visibility, 'content.attachments') ? record.attachments : [],
  }
}
