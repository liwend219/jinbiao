import { cmsSections, isTenderType, isVisible, type CmsContent } from '@jinbiao/shared'
import { siteVisibility } from './visibility'
import { db } from './database'
export function text(value: unknown, name: string, max: number, required = false) {
  if (typeof value !== 'string') throw createError({ statusCode: 400, message: `${name}格式不正确` })
  const result = value.trim()
  if (result.length > max || (required && !result)) throw createError({ statusCode: 400, message: `${name}${required && !result ? '不能为空' : `最多 ${max} 字`}` })
  return result
}
export function assetUrl(value: unknown) {
  const result = text(value ?? '', '文件地址', 300)
  if (result && !/^\/api\/media\/[a-f0-9-]{36}$/.test(result) && !['/images/architecture.jpg', '/images/city-panorama.jpg'].includes(result)) throw createError({ statusCode: 400, message: '请上传本地图片或附件' })
  return result
}
export function validateContent(input: Record<string, unknown>, existing?: CmsContent) {
  const visibility = siteVisibility()
  const enabled = (field: string) => isVisible(visibility, `content.${field}`)
  const category = String(input.category)
  if (!cmsSections.some(section => section.key === category)) throw createError({ statusCode: 400, message: '栏目不存在' })
  if (existing && category !== existing.category) throw createError({ statusCode: 400, message: '不能修改内容所属栏目' })
  const type = category === 'tenders' || enabled('type') ? text(input.type ?? '', '公告类型', 30) : existing?.type || ''
  if (category === 'tenders' && !isTenderType(type)) throw createError({ statusCode: 400, message: '请选择有效的招标信息分类' })
  const date = enabled('date') ? text(input.date, '日期', 10, true) : existing?.date || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date())
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw createError({ statusCode: 400, message: '日期格式不正确' })
  if (enabled('attachments') && (!Array.isArray(input.attachments) || input.attachments.length > 10)) throw createError({ statusCode: 400, message: '附件最多 10 个' })
  const attachments = enabled('attachments') ? (input.attachments as unknown[]).map((value: any) => {
    if (!value || typeof value !== 'object') throw createError({ statusCode: 400, message: '附件格式不正确' })
    const url = assetUrl(value.url)
    if (!url.startsWith('/api/media/')) throw createError({ statusCode: 400, message: '附件地址不正确' })
    const file = db().prepare('SELECT name, length(bytes) AS size FROM media WHERE id=?').get(url.split('/').pop()!) as { name: string; size: number } | undefined
    if (!file) throw createError({ statusCode: 400, message: '附件不存在，请重新上传' })
    return { id: url.split('/').pop()!, name: file.name, url, size: file.size }
  }) : existing?.attachments || []
  const fields: Record<string, string> = {}
  for (const key of ['name', 'creditCode', 'address', 'businessScope', 'phone', 'email', 'hours']) fields[key] = ['company', 'contact'].includes(category) && !isVisible(visibility, `${category}.${key}`) ? existing?.fields[key] || '' : text((input.fields as any)?.[key] ?? '', '企业信息', 2000)
  if (isVisible(visibility, 'contact.email') && fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) throw createError({ statusCode: 400, message: '邮箱格式不正确' })
  const sort = enabled('sort') ? Number(input.sort) : existing?.sort || 0
  if (!Number.isInteger(sort) || Math.abs(sort) > 99999) throw createError({ statusCode: 400, message: '排序必须为 -99999 到 99999 的整数' })
  const image = enabled('image') ? assetUrl(input.image) : existing?.image || ''
  if (enabled('image') && image.startsWith('/api/media/')) {
    const file = db().prepare('SELECT mime FROM media WHERE id=?').get(image.split('/').pop()!) as { mime: string } | undefined
    if (!file?.mime.startsWith('image/')) throw createError({ statusCode: 400, message: '封面图片不存在或格式不正确，请重新上传' })
  }
  return {
    category: category as CmsContent['category'], title: enabled('title') ? text(input.title, '标题', 180, true) : existing?.title || '', date,
    type, scope: enabled('scope') ? text(input.scope ?? '', '项目类别', 30) : existing?.scope || '',
    summary: enabled('summary') ? text(input.summary ?? '', '摘要', 600) : existing?.summary || '', body: enabled('body') ? text(input.body ?? '', '正文', 100000, true) : existing?.body || '',
    image, attachments, fields, sort,
  }
}
