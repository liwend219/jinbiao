import { randomUUID } from 'node:crypto'
import { cmsSections, visibilityOptions, normalizeVisibility, isVisible, type CmsContent } from '@jinbiao/shared'
import { db, records, findRecord, logAction, siteSettings } from '../utils/database'
import { requireSession, validateMutation, jsonBody, limitedBody, login, logout, changePassword, requireSuperAdmin } from '../utils/auth'
import { hashPassword, validatePassword } from '../../../../scripts/lib/admin-credentials.mjs'
import { siteVisibility, publicRecords, publicSettings, requireVisibleCategory } from '../utils/visibility'
import { validateContent, text } from '../utils/validation'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'no-store')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  const path = getRouterParam(event, 'path') || ''
  const method = event.method
  if (path === 'auth/login' && method === 'POST') { validateMutation(event); const input = await jsonBody(event); return login(event, input.username, input.password) }
  if (path === 'auth/password' && method === 'POST') { validateMutation(event); requireSession(event); return changePassword(event, await jsonBody(event)) }
  if (path === 'auth/logout' && method === 'POST') { validateMutation(event); logout(event); return { ok: true } }
  if (path === 'auth/session' && method === 'GET') { return requireSession(event) }
  if (path === 'public/portal' && method === 'GET') return { contents: publicRecords(), settings: publicSettings(), visibility: siteVisibility() }
  if (path.startsWith('media/') && method === 'GET') {
    const id = path.slice(6)
    const preview = getQuery(event).preview === '1'
    if (preview) requireSession(event)
    else {
      const url = `/api/media/${id}`
      if (publicSettings().logo !== url && !publicRecords().some(record => record.image === url || record.attachments.some(file => file.url === url))) throw createError({ statusCode: 404, message: '文件不存在或尚未发布' })
    }
    const file = db().prepare('SELECT * FROM media WHERE id=?').get(id) as { name: string; mime: string; bytes: Uint8Array } | undefined
    if (!file) throw createError({ statusCode: 404, message: '文件不存在' })
    setHeader(event, 'Content-Type', file.mime)
    setHeader(event, 'Content-Disposition', `${file.mime.startsWith('image/') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`)
    return send(event, Buffer.from(file.bytes))
  }
  if (!path.startsWith('admin/')) throw createError({ statusCode: 404, message: '接口不存在' })
  const actor = requireSession(event)
  if (method !== 'GET') validateMutation(event, path !== 'admin/uploads')
  if (path === 'admin/users' || path.startsWith('admin/users/')) {
    requireSuperAdmin(event)
    if (path === 'admin/users' && method === 'GET') return db().prepare('SELECT id, username, role, created_at AS createdAt FROM admin_users ORDER BY created_at, id').all()
    if (path === 'admin/users' && method === 'POST') {
      const input = await jsonBody(event)
      requireSession(event)
      const username = typeof input.username === 'string' ? input.username.trim() : ''
      if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{2,49}$/.test(username)) throw createError({ statusCode: 400, message: '用户名须为 3 至 50 位英文字母、数字、下划线、点或短横线，首位不能为点或短横线' })
      if (input.role !== undefined && input.role !== 'admin') throw createError({ statusCode: 400, message: '只能新增二级管理员' })
      try { validatePassword(input.password) } catch (error) { throw createError({ statusCode: 400, message: (error as Error).message }) }
      if (input.password !== input.confirmPassword) throw createError({ statusCode: 400, message: '两次输入的密码不一致' })
      const hash = await hashPassword(input.password)
      const connection = db()
      const user = { id: randomUUID(), username, role: 'admin', createdAt: new Date().toISOString() }
      connection.exec('BEGIN IMMEDIATE')
      try {
        requireSuperAdmin(event)
        if (connection.prepare('SELECT id FROM admin_users WHERE username=?').get(username)) throw createError({ statusCode: 409, message: '该用户名已存在，请更换（不区分大小写）' })
        connection.prepare('INSERT INTO admin_users VALUES (?, ?, ?, ?, ?)').run(user.id, username, hash, user.role, user.createdAt)
        logAction('新增二级管理员', `${actor.username} → ${username}`)
        connection.exec('COMMIT')
      } catch (error) { connection.exec('ROLLBACK'); throw error }
      return user
    }
    const id = path.match(/^admin\/users\/([^/]+)$/)?.[1]
    if (id && method === 'DELETE') {
      // Consume the request before authorizing again; deleted accounts cannot finish a pending mutation.
      await jsonBody(event)
      const connection = db()
      connection.exec('BEGIN IMMEDIATE')
      try {
        requireSuperAdmin(event)
        const user = connection.prepare('SELECT username, role FROM admin_users WHERE id=?').get(id) as { username: string; role: string } | undefined
        if (!user) throw createError({ statusCode: 404, message: '管理员不存在或已删除' })
        if (user.role !== 'admin') throw createError({ statusCode: 403, message: '不能删除最高管理员' })
        connection.prepare('DELETE FROM sessions WHERE user_id=?').run(id)
        connection.prepare('DELETE FROM admin_users WHERE id=?').run(id)
        logAction('删除二级管理员', `${actor.username} → ${user.username}`)
        connection.exec('COMMIT')
      } catch (error) { connection.exec('ROLLBACK'); throw error }
      return { ok: true }
    }
    throw createError({ statusCode: 405, message: '不支持此操作' })
  }
  if (path === 'admin/visibility' && method === 'GET') return siteVisibility()
  if (path === 'admin/visibility' && method === 'PUT') {
    const input = await jsonBody(event)
    requireSession(event)
    if (Object.keys(input).some(key => !visibilityOptions.some(option => option.key === key) || typeof input[key] !== 'boolean')) throw createError({ statusCode: 400, message: '开关配置格式不正确' })
    // Merge partial updates so changing one switch cannot reset any others.
    const next = normalizeVisibility({ ...siteVisibility(), ...input })
    db().prepare("INSERT INTO settings VALUES ('visibility', ?) ON CONFLICT(id) DO UPDATE SET value=excluded.value").run(JSON.stringify(next))
    logAction('更新显示开关', actor.username)
    return next
  }
  if (path === 'admin/contents' && method === 'GET') return records()
  if (path === 'admin/contents' && method === 'POST') {
    const input = await jsonBody(event)
    requireSession(event)
    requireVisibleCategory(String(input.category), String(input.type || ''))
    const record: CmsContent = { ...validateContent(input), id: randomUUID(), version: 1, status: 'draft', hasChanges: true, updatedAt: new Date().toISOString() }
    db().prepare('INSERT INTO records VALUES (?, ?, NULL)').run(record.id, JSON.stringify(record))
    logAction('新增草稿', record.title)
    return record
  }
  const match = path.match(/^admin\/contents\/([^/]+)(?:\/(publish|unpublish))?$/)
  if (match) {
    if (method === 'GET' && !match[2]) return findRecord(match[1]!)
    const input = await jsonBody(event)
    requireSession(event)
    const record = findRecord(match[1]!)
    if (input.version !== record.version) throw createError({ statusCode: 409, message: '内容已被其他操作修改，请刷新后再试' })
    if (method === 'PUT' && !match[2]) {
      requireVisibleCategory(record.category, String(input.type || record.type))
      const next = { ...record, ...validateContent(input, record), version: record.version + 1, hasChanges: true, updatedAt: new Date().toISOString() }
      db().prepare('UPDATE records SET draft=? WHERE id=?').run(JSON.stringify(next), record.id)
      logAction('保存草稿', next.title)
      return next
    }
    if (method === 'POST' && match[2]) {
      const publish = match[2] === 'publish'
      if (publish) requireVisibleCategory(record.category, record.type)
      const next: CmsContent = { ...record, version: record.version + 1, status: publish ? 'published' : 'offline', hasChanges: false, updatedAt: new Date().toISOString() }
      db().prepare('UPDATE records SET draft=?, published=? WHERE id=?').run(JSON.stringify(next), publish ? JSON.stringify(next) : null, record.id)
      logAction(publish ? '发布内容' : '下架内容', next.title)
      return next
    }
    if (method === 'DELETE' && !match[2]) {
      db().prepare('DELETE FROM records WHERE id=?').run(record.id)
      logAction('删除内容', record.title)
      return { ok: true }
    }
  }
  if (path === 'admin/uploads' && method === 'POST') {
    const bytes = await limitedBody(event, 8 * 1024 * 1024)
    requireSession(event)
    const hex = bytes.subarray(0, 12).toString('hex')
    const mime = hex.startsWith('89504e470d0a1a0a') ? 'image/png' : hex.startsWith('ffd8ff') ? 'image/jpeg' : bytes.subarray(0, 6).toString().match(/^GIF8[79]a$/) ? 'image/gif' : bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : bytes.subarray(0, 5).toString() === '%PDF-' ? 'application/pdf' : ''
    if (!mime) throw createError({ statusCode: 400, message: '仅支持 PNG、JPEG、GIF、WebP 图片及 PDF，单个文件不超过 8MB' })
    const id = randomUUID()
    const rawName = getHeader(event, 'x-file-name') || 'file'
    let name: string
    try { name = text(decodeURIComponent(rawName), '文件名称', 180, true) } catch { name = 'file' }
    const extensions: Record<string, string> = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'application/pdf': '.pdf' }
    name = name.replace(/[\\/\r\n\x00-\x1f]/g, '_').replace(/\.[^.]+$/, '') + extensions[mime]
    db().prepare('INSERT INTO media VALUES (?, ?, ?, ?, ?)').run(id, name, mime, bytes, new Date().toISOString())
    logAction('上传文件', name)
    return { id, name, url: `/api/media/${id}`, size: bytes.length, mime }
  }
  if (path === 'admin/media' && method === 'GET') return db().prepare('SELECT id, name, mime, length(bytes) AS size, created FROM media ORDER BY created DESC').all()
  if (path === 'admin/logs' && method === 'GET') return db().prepare('SELECT * FROM audit ORDER BY created DESC LIMIT 200').all()
  if (path === 'admin/settings' && method === 'GET') return siteSettings()
  if (path === 'admin/settings' && method === 'PUT') {
    const input = await jsonBody(event)
    requireSession(event)
    const visibility = siteVisibility()
    const previous = siteSettings()
    const logo = !isVisible(visibility, 'site.logo') || input.logo === undefined ? previous.logo : text(input.logo, 'Logo 地址', 300)
    if (logo && isVisible(visibility, 'site.logo')) {
      if (!/^\/api\/media\/[a-f0-9-]{36}$/.test(logo)) throw createError({ statusCode: 400, message: '请上传 Logo 图片' })
      const file = db().prepare('SELECT mime FROM media WHERE id=?').get(logo.split('/').pop()!) as { mime: string } | undefined
      if (!file?.mime.startsWith('image/')) throw createError({ statusCode: 400, message: 'Logo 图片不存在或格式不正确，请重新上传' })
    }
    const settings = { siteName: isVisible(visibility, 'site.siteName') ? text(input.siteName, '网站名称', 60, true) : previous.siteName, description: isVisible(visibility, 'site.description') ? text(input.description, '网站说明', 180) : previous.description, registration: isVisible(visibility, 'site.registration') ? text(input.registration, '备案信息', 100) : previous.registration, logo }
    db().prepare("UPDATE settings SET value=? WHERE id='site'").run(JSON.stringify(settings))
    logAction('更新网站设置', settings.siteName)
    return settings
  }
  throw createError({ statusCode: 405, message: '不支持此操作' })
})
