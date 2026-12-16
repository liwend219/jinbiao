import type { DatabaseSync } from 'node:sqlite'
import { normalizeTenderType } from '@jinbiao/shared'

const migration = 'schema:tender-information-v2'
function convert(value: string | null): string | null {
  if (value === null) return null
  const record = JSON.parse(value)
  if (!['tenders', 'awards'].includes(record.category)) return value
  const oldCategory = record.category
  record.category = 'tenders'
  if (oldCategory === 'awards') {
    record.type = String(record.title).includes('候选人') ? '评标结果公示' : '中标结果公告'
  } else if (record.type === '其他公告' && /候选人|评标结果/.test(String(record.title))) {
    record.type = '评标结果公示'
  } else {
    record.type = normalizeTenderType(record.type) || '招标公告'
  }
  return JSON.stringify(record)
}
export function migrateTenderInformation(connection: DatabaseSync) {
  if (connection.prepare('SELECT id FROM settings WHERE id=?').get(migration)) return
  connection.exec('BEGIN IMMEDIATE')
  try {
    if (!connection.prepare('SELECT id FROM settings WHERE id=?').get(migration)) {
      connection.exec('CREATE TABLE IF NOT EXISTS migration_backups (migration TEXT NOT NULL, id TEXT NOT NULL, draft TEXT NOT NULL, published TEXT, PRIMARY KEY (migration, id))')
      const rows = connection.prepare('SELECT id, draft, published FROM records').all() as { id: string; draft: string; published: string | null }[]
      for (const row of rows) {
        const draft = convert(row.draft)!
        const published = convert(row.published)
        if (draft === row.draft && published === row.published) continue
        connection.prepare('INSERT INTO migration_backups VALUES (?, ?, ?, ?)').run(migration, row.id, row.draft, row.published)
        connection.prepare('UPDATE records SET draft=?, published=? WHERE id=?').run(draft, published, row.id)
      }
      connection.prepare('INSERT INTO settings VALUES (?, ?)').run(migration, new Date().toISOString())
    }
    connection.exec('COMMIT')
  } catch (error) { connection.exec('ROLLBACK'); throw error }
}
