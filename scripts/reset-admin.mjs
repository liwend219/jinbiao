import { DatabaseSync } from 'node:sqlite'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'
import { credentialSchema, readCredential, hashPassword, validatePassword, writeCredential } from './lib/admin-credentials.mjs'

// Accept only a database path. Passwords must never be supplied as command arguments or environment variables.
const args = process.argv.slice(2)
if (args.length && (args.length !== 2 || args[0] !== '--database')) {
  console.error('用法：npm run reset:admin -- [--database /absolute/path/cms.sqlite]')
  process.exit(1)
}
const envFile = fileURLToPath(new URL('../apps/web/.env', import.meta.url))
const local = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {}
const databasePath = resolve(args[1] || process.env.NUXT_CMS_DATABASE_PATH || local.NUXT_CMS_DATABASE_PATH || fileURLToPath(new URL('../data/cms.sqlite', import.meta.url)))
function secret(prompt) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('请在交互式终端运行，密码输入不会回显')
  return new Promise((resolveSecret, reject) => {
    let value = ''
    process.stdout.write(prompt)
    process.stdin.setEncoding('utf8')
    process.stdin.setRawMode(true)
    process.stdin.resume()
    function done(error) {
      process.stdin.off('data', onData)
      process.stdin.setRawMode(false)
      process.stdin.pause()
      process.stdout.write('\n')
      if (error) reject(error); else resolveSecret(value)
    }
    function onData(chunk) {
      for (const char of chunk) {
        if (char === '\u0003' || char === '\u0004') { done(new Error('已取消，未修改密码')); return }
        if (char === '\r' || char === '\n') { done(); return }
        if (char === '\u007f' || char === '\b') value = [...value].slice(0, -1).join('')
        else if (char >= ' ' && [...value].length < 201) value += char
      }
    }
    process.stdin.on('data', onData)
  })
}
let connection
try {
  if (!existsSync(databasePath)) throw new Error('数据库不存在，请先启动官网，或通过 --database 指定实际数据库路径')
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('请在交互式终端运行，密码输入不会回显')
  connection = new DatabaseSync(databasePath)
  connection.exec('PRAGMA busy_timeout=5000')
  // Refuse unrelated SQLite files before adding a credentials table.
  for (const table of ['settings', 'sessions', 'audit']) if (!connection.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table)) throw new Error('所选文件不是本项目 CMS 数据库')
  credentialSchema(connection)
  const username = readCredential(connection)?.username || process.env.NUXT_ADMIN_USERNAME || local.NUXT_ADMIN_USERNAME || 'admin'
  console.log(`将重置数据库 ${databasePath} 中的最高管理员密码，并使该账号的所有登录会话失效。`)
  const password = await secret('新密码（12 至 200 个字符，不回显）：')
  validatePassword(password)
  const confirm = await secret('再次输入新密码：')
  if (password !== confirm) throw new Error('两次密码不一致，未修改密码')
  const hash = await hashPassword(password)
  connection.exec('BEGIN IMMEDIATE')
  try {
    writeCredential(connection, username, hash, '服务器重置管理员密码')
    connection.exec('COMMIT')
  } catch (error) { connection.exec('ROLLBACK'); throw error }
  console.log('最高管理员密码已重置，该账号的所有会话已失效；无需重启服务。')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally { connection?.close() }
