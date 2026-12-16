import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, chmodSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { CmsContent, SiteSettings } from '@jinbiao/shared'
import { credentialSchema } from '../../../../scripts/lib/admin-credentials.mjs'
import { migrateTenderInformation } from './tender-migration'

let database: DatabaseSync | undefined
export function db() {
  if (database) return database
  const path = String(useRuntimeConfig().cmsDatabasePath)
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const connection = new DatabaseSync(path)
  chmodSync(path, 0o600)
  connection.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, draft TEXT NOT NULL, published TEXT);
    CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL, bytes BLOB NOT NULL, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, action TEXT NOT NULL, title TEXT NOT NULL, created TEXT NOT NULL);
  `)
  credentialSchema(connection)
  // Initialize only the website settings; content is created through the admin.
  connection.prepare('INSERT OR IGNORE INTO settings VALUES (?, ?)').run('site', JSON.stringify({ siteName: '湖北汇远思诚工程咨询有限公司', description: '企业资讯与招标采购信息发布窗口', registration: '', logo: '' }))
  migrateTenderInformation(connection)
  database = connection
  return connection
}
// Keep the API model stable when reading records written by earlier versions.
function decodeRecord(value: string): CmsContent {
  const record = JSON.parse(value)
  const keys: (keyof CmsContent)[] = ['id', 'category', 'title', 'date', 'type', 'scope', 'summary', 'body', 'image', 'attachments', 'fields', 'sort', 'version', 'status', 'hasChanges', 'updatedAt']
  return Object.fromEntries(keys.map(key => [key, record[key]])) as unknown as CmsContent
}
export function records(publicOnly = false): CmsContent[] {
  const rows = db().prepare(publicOnly ? 'SELECT published AS value FROM records WHERE published IS NOT NULL' : 'SELECT draft AS value FROM records').all() as { value: string }[]
  return rows.map(row => decodeRecord(row.value)).sort((a, b) => b.sort - a.sort || b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
}
export function findRecord(id: string) {
  const row = db().prepare('SELECT draft FROM records WHERE id=?').get(id) as { draft: string } | undefined
  if (!row) throw createError({ statusCode: 404, message: '内容不存在' })
  return decodeRecord(row.draft)
}
export function logAction(action: string, title: string) {
  db().prepare('INSERT INTO audit VALUES (?, ?, ?, ?)').run(randomUUID(), action, title, new Date().toISOString())
}
export function siteSettings(): SiteSettings {
  const row = db().prepare("SELECT value FROM settings WHERE id='site'").get() as { value: string }
  return { logo: '', ...JSON.parse(row.value) }
}
