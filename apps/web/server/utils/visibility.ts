import { normalizeVisibility, cmsSections, isVisible, categoryVisible, visibleRecord, type Visibility } from '@jinbiao/shared'
import { db, records, siteSettings } from './database'
export function siteVisibility(): Visibility {
  const row = db().prepare("SELECT value FROM settings WHERE id='visibility'").get() as { value: string } | undefined
  return normalizeVisibility(row ? JSON.parse(row.value) : undefined)
}
export function publicRecords() {
  const visibility = siteVisibility()
  return records(true).filter(record => categoryVisible(visibility, record.category, record.type)).map(record => visibleRecord(record, visibility))
    .sort((a, b) => b.sort - a.sort || b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
}
export function publicSettings() {
  const visibility = siteVisibility()
  const settings = siteSettings()
  return Object.fromEntries(Object.entries(settings).map(([key, value]) => [key, isVisible(visibility, `site.${key}`) ? value : ''])) as typeof settings
}
export function requireVisibleCategory(category: string, type?: string) {
  if (!cmsSections.some(section => section.key === category)) throw createError({ statusCode: 400, message: '栏目不存在' })
  if (!categoryVisible(siteVisibility(), category, type)) throw createError({ statusCode: 409, message: '该栏目或分类已关闭，请先在「显示开关」中开启' })
}
