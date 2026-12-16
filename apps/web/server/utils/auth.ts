import { createHash, randomBytes } from 'node:crypto'
import type { AdminSession } from '@jinbiao/shared'
import type { H3Event } from 'h3'
import { db } from './database'
import { readCredential, hashPassword, verifyPassword, validatePassword, writeCredential, writeUserPassword, type Credential } from '../../../../scripts/lib/admin-credentials.mjs'
const cookieName = 'jinbiao_session'
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export function requireSession(event: H3Event): AdminSession {
  const token = getCookie(event, cookieName)
  const row = token ? db().prepare(`SELECT u.id, u.username, u.role, s.expires FROM sessions s
    JOIN admin_users u ON u.id=s.user_id WHERE s.token=?`).get(digest(token)) as (AdminSession & { expires: number }) | undefined : undefined
  if (!row || row.expires <= Date.now()) throw createError({ statusCode: 401, message: '请先登录管理后台' })
  return { id: row.id, username: row.username, role: row.role }
}
export function requireSuperAdmin(event: H3Event) {
  const user = requireSession(event)
  if (user.role !== 'super_admin') throw createError({ statusCode: 403, message: '仅最高管理员可管理管理员账号' })
  return user
}
function identity(credential: Credential): AdminSession { return { id: credential.id, username: credential.username, role: credential.role } }
export function validateMutation(event: H3Event, json = true) {
  const origin = getHeader(event, 'origin')
  const allowed = String(useRuntimeConfig().adminOrigins).split(',').map(value => value.trim())
  if (origin && !allowed.includes(origin) && origin !== getRequestURL(event).origin) throw createError({ statusCode: 403, message: '请求来源不受信任' })
  if (json && !getHeader(event, 'content-type')?.startsWith('application/json')) throw createError({ statusCode: 415, message: '请使用 JSON 请求' })
}
export async function limitedBody(event: H3Event, limit = 250_000) {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of event.node.req) {
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += data.length
    if (size > limit) throw createError({ statusCode: 413, message: '提交内容超出大小限制' })
    chunks.push(data)
  }
  return Buffer.concat(chunks)
}
export async function jsonBody(event: H3Event): Promise<Record<string, unknown>> {
  try {
    const value = JSON.parse((await limitedBody(event)).toString('utf8'))
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error()
    return value
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) throw error
    throw createError({ statusCode: 400, message: '请求内容格式不正确' })
  }
}
const attempts = new Map<string, { count: number; until: number }>()
function attemptKey(event: H3Event) { return getRequestIP(event) || 'local' }
function checkAttempts(event: H3Event) {
  const attempt = attempts.get(attemptKey(event))
  if (attempt && attempt.until > Date.now() && attempt.count >= 10) throw createError({ statusCode: 429, message: '尝试次数过多，请 15 分钟后再试' })
}
function failedAttempt(event: H3Event) {
  const key = attemptKey(event)
  const attempt = attempts.get(key)
  if (attempts.size > 10000) for (const [ip, entry] of attempts) if (entry.until <= Date.now()) attempts.delete(ip)
  attempts.set(key, { count: attempt && attempt.until > Date.now() ? attempt.count + 1 : 1, until: attempt && attempt.until > Date.now() ? attempt.until : Date.now() + 900_000 })
}
async function credentials() {
  const connection = db()
  let credential = readCredential(connection)
  if (credential) return credential
  const config = useRuntimeConfig()
  if (!config.adminPassword) throw createError({ statusCode: 503, message: '尚未初始化管理员，请运行 npm run setup:admin 或 npm run reset:admin' })
  const hash = await hashPassword(String(config.adminPassword))
  connection.exec('BEGIN IMMEDIATE')
  try {
    // A CLI reset or another request may have initialized while hashing.
    credential = readCredential(connection)
    if (!credential) writeCredential(connection, String(config.adminUsername), hash, '初始化管理员凭据')
    connection.exec('COMMIT')
  } catch (error) { connection.exec('ROLLBACK'); throw error }
  return readCredential(connection)!
}
export async function login(event: H3Event, username: unknown, password: unknown) {
  checkAttempts(event)
  const primary = await credentials()
  const credential = typeof username === 'string' && username.length <= 100 ? db().prepare('SELECT * FROM admin_users WHERE username=?').get(username) as Credential | undefined : undefined
  const valid = await verifyPassword(password, (credential || primary).password_hash)
  if (!credential || !valid) {
    failedAttempt(event)
    throw createError({ statusCode: 401, message: '用户名或密码不正确' })
  }
  const token = randomBytes(32).toString('hex')
  const connection = db()
  connection.exec('BEGIN IMMEDIATE')
  try {
    // Serialize session creation with password changes, including CLI resets in another process.
    if (readCredential(connection, credential.id)?.password_hash !== credential.password_hash) throw createError({ statusCode: 401, message: '登录凭据已变更，请重新登录' })
    connection.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
    const previous = getCookie(event, cookieName)
    if (previous) connection.prepare('DELETE FROM sessions WHERE token=?').run(digest(previous))
    connection.prepare('INSERT INTO sessions (token, expires, user_id) VALUES (?, ?, ?)').run(digest(token), Date.now() + 8 * 3600_000, credential.id)
    connection.exec('COMMIT')
  } catch (error) { connection.exec('ROLLBACK'); throw error }
  attempts.delete(attemptKey(event))
  setCookie(event, cookieName, token, { httpOnly: true, sameSite: 'lax', secure: getRequestURL(event).protocol === 'https:', path: '/api', maxAge: 8 * 3600 })
  return identity(credential)
}
export async function changePassword(event: H3Event, input: Record<string, unknown>) {
  const user = requireSession(event)
  checkAttempts(event)
  try { validatePassword(input.newPassword) } catch (error) { throw createError({ statusCode: 400, message: (error as Error).message }) }
  if (input.newPassword !== input.confirmPassword) throw createError({ statusCode: 400, message: '两次输入的新密码不一致' })
  const credential = readCredential(db(), user.id)!
  if (!await verifyPassword(input.currentPassword, credential.password_hash)) {
    failedAttempt(event)
    // Keep a valid session active when only the current password is wrong.
    throw createError({ statusCode: 400, message: '当前密码不正确' })
  }
  if (input.currentPassword === input.newPassword) throw createError({ statusCode: 400, message: '新密码不能与当前密码相同' })
  const hash = await hashPassword(input.newPassword)
  const connection = db()
  connection.exec('BEGIN IMMEDIATE')
  try {
    requireSession(event)
    if (readCredential(connection, credential.id)?.password_hash !== credential.password_hash) throw createError({ statusCode: 409, message: '密码已被其他操作修改，请重新登录' })
    writeUserPassword(connection, credential.id, hash, '修改管理员密码')
    connection.exec('COMMIT')
  } catch (error) { connection.exec('ROLLBACK'); throw error }
  attempts.delete(attemptKey(event))
  deleteCookie(event, cookieName, { path: '/api' })
  return { ok: true }
}
export function logout(event: H3Event) {
  const token = getCookie(event, cookieName)
  if (token) db().prepare('DELETE FROM sessions WHERE token=?').run(digest(token))
  deleteCookie(event, cookieName, { path: '/api' })
}
