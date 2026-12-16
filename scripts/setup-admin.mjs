import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const file = fileURLToPath(new URL('../apps/web/.env', import.meta.url))
let env = existsSync(file) ? readFileSync(file, 'utf8') : ''
if (/^NUXT_ADMIN_PASSWORD=.+/m.test(env)) {
  console.log('初始化密码已配置，保留现有配置；已初始化账号以数据库密码为准，忘记密码请运行 npm run reset:admin。')
} else {
  if (!/^NUXT_ADMIN_USERNAME=/m.test(env)) env += '\nNUXT_ADMIN_USERNAME=admin\n'
  env = env.replace(/^NUXT_ADMIN_PASSWORD=.*$/m, '') + `\nNUXT_ADMIN_PASSWORD=${randomBytes(18).toString('base64url')}\n`
  writeFileSync(file, env, { mode: 0o600 })
  chmodSync(file, 0o600)
  console.log('已生成管理员账号配置：apps/web/.env。请在本机查看密码，不要提交此文件。')
}
