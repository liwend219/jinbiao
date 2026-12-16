import { randomBytes, scrypt, timingSafeEqual, randomUUID } from 'node:crypto'
import { promisify } from 'node:util'
const derive = promisify(scrypt)
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
export function validatePassword(password) {
  if (typeof password !== 'string' || [...password].length < 12 || [...password].length > 200 || Buffer.byteLength(password) > 800) throw new Error('新密码须为 12 至 200 个字符，可使用较长的密码短语')
}
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const key = await derive(password, salt, 64, options)
  return `scrypt$32768$8$1$${salt}$${key.toString('hex')}`
}
export async function verifyPassword(password, encoded) {
  if (typeof password !== 'string' || Buffer.byteLength(password) > 800) return false
  const parts = encoded.split('$')
  if (parts.length !== 6 || parts.slice(0, 4).join('$') !== 'scrypt$32768$8$1' || !/^[a-f0-9]{32}$/.test(parts[4]) || !/^[a-f0-9]{128}$/.test(parts[5])) return false
  const received = await derive(password, parts[4], 64, options)
  return timingSafeEqual(received, Buffer.from(parts[5], 'hex'))
}
export function credentialSchema(connection) {
  connection.exec('BEGIN IMMEDIATE')
  try {
    connection.exec(`CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('super_admin', 'admin')),
      created_at TEXT NOT NULL
    ); CREATE UNIQUE INDEX IF NOT EXISTS one_super_admin ON admin_users(role) WHERE role='super_admin';`)
    const columns = connection.prepare('PRAGMA table_info(sessions)').all()
    if (!columns.some(column => column.name === 'user_id')) {
      // Old sessions have no owner and must not accidentally gain access to another account.
      connection.exec('DELETE FROM sessions; ALTER TABLE sessions ADD COLUMN user_id TEXT')
    }
    const legacy = connection.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='admin_credentials'").get()
    if (legacy) {
      const old = connection.prepare('SELECT username, password_hash FROM admin_credentials WHERE id=1').get()
      if (old && !readCredential(connection)) {
        connection.prepare('INSERT INTO admin_users VALUES (?, ?, ?, ?, ?)').run('primary-admin', old.username, old.password_hash, 'super_admin', new Date().toISOString())
        connection.prepare('DELETE FROM sessions').run()
      }
      connection.exec('DROP TABLE admin_credentials')
    }
    connection.exec('CREATE INDEX IF NOT EXISTS sessions_user_id ON sessions(user_id)')
    connection.exec('COMMIT')
  } catch (error) { connection.exec('ROLLBACK'); throw error }
}
// No id means the highest administrator; retained for bootstrap and the server recovery command.
export function readCredential(connection, id) {
  return id === undefined
    ? connection.prepare("SELECT * FROM admin_users WHERE role='super_admin'").get()
    : connection.prepare('SELECT * FROM admin_users WHERE id=?').get(id)
}
// All callers already hold a transaction: changing credentials and revoking owned sessions are atomic.
export function writeUserPassword(connection, id, hash, action) {
  const user = readCredential(connection, id)
  if (!user) throw new Error('管理员不存在')
  connection.prepare('UPDATE admin_users SET password_hash=? WHERE id=?').run(hash, id)
  connection.prepare('DELETE FROM sessions WHERE user_id=?').run(id)
  connection.prepare('INSERT INTO audit VALUES (?, ?, ?, ?)').run(randomUUID(), action, user.username, new Date().toISOString())
}
export function writeCredential(connection, username, hash, action) {
  let user = readCredential(connection)
  if (!user) {
    connection.prepare('INSERT INTO admin_users VALUES (?, ?, ?, ?, ?)').run('primary-admin', username, hash, 'super_admin', new Date().toISOString())
    user = readCredential(connection)
  }
  writeUserPassword(connection, user.id, hash, action)
}
