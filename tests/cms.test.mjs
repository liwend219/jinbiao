import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { hashPassword, verifyPassword, writeCredential, readCredential, credentialSchema } from '../scripts/lib/admin-credentials.mjs'
import { randomBytes } from 'node:crypto'

// Uses a temporary SQLite file and a temporary port. Never mutates the working CMS database.
test('内容发布、权限、文件访问和持久化联动', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'jinbiao-cms-test-'))
  const password = randomBytes(24).toString('hex')
  let processHandle
  let base = ''
  let cookie = ''
  let primaryPassword = password
  async function start() {
    let output = ''
    processHandle = spawn(process.execPath, [resolve('apps/web/.output/server/index.mjs')], {
      env: { ...process.env, NITRO_HOST: '127.0.0.1', NITRO_PORT: '0', NUXT_CMS_DATABASE_PATH: join(directory, 'cms.sqlite'), NUXT_ADMIN_USERNAME: 'test-admin', NUXT_ADMIN_PASSWORD: password },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    processHandle.stdout.on('data', value => { output += value })
    processHandle.stderr.on('data', value => { output += value })
    for (let i = 0; i < 100; i++) {
      const match = output.match(/Listening on (http:\/\/127\.0\.0\.1:\d+)/)
      if (match) { base = match[1]; return }
      if (processHandle.exitCode !== null) throw new Error(output)
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    throw new Error(`启动超时: ${output}`)
  }
  async function stop() {
    if (!processHandle || processHandle.exitCode !== null) return
    const exited = new Promise(resolve => processHandle.once('exit', resolve))
    processHandle.kill('SIGTERM')
    await exited
  }
  async function api(path, method = 'GET', body, status = 200, authenticated = true, extraHeaders = {}) {
    const response = await fetch(`${base}/api${path}`, {
      method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(authenticated && cookie ? { Cookie: cookie } : {}), ...extraHeaders },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
    assert.equal(response.status, status, `${method} ${path}: ${await response.clone().text()}`)
    return response
  }
  const portal = async () => (await (await api('/public/portal')).json()).contents
  const payload = category => ({ category, title: `联动测试-${category}`, date: '2026-12-08', type: category === 'tenders' ? '招标公告' : '信息发布', scope: '工程建设', summary: '测试摘要', body: '第一版正文', image: '', attachments: [], fields: {}, sort: 0 })
  try {
    await start()
    await t.test('新数据库内容为空且页面无预置标记', async () => {
      assert.equal((await portal()).length, 0)
      const html = await (await fetch(base)).text()
      assert.ok(html.includes('暂无已发布'))
      assert.ok(!html.includes('public-demo-tag'))
    })
    await t.test('升级保留已有内容和网站设置，接口忽略旧版本附加字段', async () => {
      await stop()
      const connection = new DatabaseSync(join(directory, 'cms.sqlite'))
      const existing = { ...payload('news'), id: 'existing-content', version: 1, status: 'published', hasChanges: false, updatedAt: new Date().toISOString(), retiredMetadata: true }
      connection.prepare('INSERT INTO records VALUES (?, ?, ?)').run(existing.id, JSON.stringify(existing), JSON.stringify(existing))
      const settings = JSON.parse(connection.prepare("SELECT value FROM settings WHERE id='site'").get().value)
      settings.siteName = '原有企业名称'
      connection.prepare("UPDATE settings SET value=? WHERE id='site'").run(JSON.stringify(settings))
      connection.close()
      await start()
      const current = (await portal()).find(item => item.id === existing.id)
      assert.equal(current.body, existing.body)
      assert.equal(current.title, existing.title)
      assert.equal(current.status, 'published')
      assert.ok(!('retiredMetadata' in current))
      assert.equal((await (await api('/public/portal')).json()).settings.siteName, '原有企业名称')
    })
    await t.test('未登录不可访问管理接口，登录和来源校验有效', async () => {
      await api('/admin/contents', 'GET', undefined, 401, false)
      await api('/admin/settings', 'PUT', { siteName: '恶意修改' }, 401, false)
      await api('/auth/login', 'POST', { username: 'test-admin', password: 'wrong' }, 401, false)
      await api('/auth/login', 'POST', { username: 'test-admin', password }, 403, false, { Origin: 'https://untrusted.example' })
      const login = await api('/auth/login', 'POST', { username: 'test-admin', password }, 200, false)
      cookie = login.headers.get('set-cookie').split(';')[0]
      assert.ok(cookie.startsWith('jinbiao_session='))
      assert.match(login.headers.get('set-cookie'), /HttpOnly/i)
    })
    let persistentId = ''
    await t.test('九个栏目均可增、改、发布、下架和删除；草稿不会泄漏', async () => {
      for (const category of ['news', 'updates', 'company-news', 'tenders', 'policies', 'showcase', 'company', 'qualifications', 'contact']) {
        if (category === 'showcase') await api('/admin/visibility', 'PUT', { 'module.showcase': true })
        let record = await (await api('/admin/contents', 'POST', payload(category))).json()
        assert.ok(!(await portal()).some(item => item.id === record.id))
        const draftUrl = ['company', 'qualifications', 'contact'].includes(category) ? null : `/${category}/${record.id}`
        if (draftUrl) assert.equal((await fetch(base + draftUrl)).status, 404)
        record = await (await api(`/admin/contents/${record.id}/publish`, 'POST', { version: record.version })).json()
        assert.equal((await portal()).find(item => item.id === record.id).body, '第一版正文')
        const previousVersion = record.version
        record = await (await api(`/admin/contents/${record.id}`, 'PUT', { ...record, body: '第二版正文 <script>alert(1)</script>' })).json()
        assert.equal((await portal()).find(item => item.id === record.id).body, '第一版正文')
        await api(`/admin/contents/${record.id}/publish`, 'POST', { version: previousVersion }, 409)
        record = await (await api(`/admin/contents/${record.id}/publish`, 'POST', { version: record.version })).json()
        assert.match((await portal()).find(item => item.id === record.id).body, /第二版/)
        const url = category === 'company' ? '/about' : ['qualifications', 'contact'].includes(category) ? `/${category}` : draftUrl
        const page = await fetch(base + url)
        assert.equal(page.status, 200, category)
        const html = await page.text()
        assert.ok(html.includes(`联动测试-${category}`), category)
        assert.ok(!html.includes('<script>alert(1)</script>'))
        record = await (await api(`/admin/contents/${record.id}/unpublish`, 'POST', { version: record.version })).json()
        assert.ok(!(await portal()).some(item => item.id === record.id))
        if (category === 'news') { persistentId = record.id; continue }
        await api(`/admin/contents/${record.id}`, 'DELETE', { version: record.version })
        await api(`/admin/contents/${record.id}`, 'GET', undefined, 404)
        if (category === 'showcase') await api('/admin/visibility', 'PUT', { 'module.showcase': false })
      }
    })
    await t.test('四类招标信息均可发布、筛选、修改分类和撤下', async () => {
      const types = ['招标公告', '答疑澄清', '评标结果公示', '中标结果公告']
      const created = []
      for (const type of types) {
        let item = await (await api('/admin/contents', 'POST', { ...payload('tenders'), title: `分类测试-${type}`, type })).json()
        item = await (await api(`/admin/contents/${item.id}/publish`, 'POST', { version: item.version })).json()
        created.push(item)
      }
      for (const item of created) {
        const response = await fetch(`${base}/tenders?type=${encodeURIComponent(item.type)}`)
        assert.equal(response.status, 200)
        const html = await response.text()
        const links = [...html.matchAll(/<a\b(?=[^>]*class="article-row")[^>]*>/g)].map(match => match[0])
        assert.ok(links.some(link => link.includes(item.id)), item.type)
        assert.ok(created.filter(other => other.id !== item.id).every(other => links.every(link => !link.includes(other.id))), item.type)
        const detail = await (await fetch(`${base}/tenders/${item.id}`)).text()
        assert.ok(detail.includes('返回列表'))
        assert.ok(detail.includes(encodeURIComponent(item.type)))
      }
      let item = created[0]
      item = await (await api(`/admin/contents/${item.id}`, 'PUT', { ...item, type: '答疑澄清' })).json()
      assert.equal((await portal()).find(record => record.id === item.id).type, '招标公告')
      item = await (await api(`/admin/contents/${item.id}/publish`, 'POST', { version: item.version })).json()
      assert.equal((await portal()).find(record => record.id === item.id).type, '答疑澄清')
      created[0] = item
      await api('/admin/contents', 'POST', { ...payload('tenders'), type: '不存在的分类' }, 400)
      await api('/admin/contents', 'POST', { ...payload('tenders'), type: '变更公告' }, 400)
      for (const type of ['招标预公告', '项目招标', '澄清答疑', '其他公告']) await api('/admin/contents', 'POST', { ...payload('tenders'), type }, 400)
      await api('/admin/contents', 'POST', payload('awards'), 400)
      for (const record of created) await api(`/admin/contents/${record.id}`, 'DELETE', { version: record.version })
    })
    await t.test('旧中标与招标记录迁移保留 ID、草稿隔离、下架状态和原始备份', async () => {
      await stop()
      const connection = new DatabaseSync(join(directory, 'cms.sqlite'))
      connection.prepare('DELETE FROM settings WHERE id=?').run('schema:tender-information-v2')
      const make = (id, category, type, title) => ({ ...payload('tenders'), id, category, type, title, status: 'published', version: 7, hasChanges: true, updatedAt: '2026-12-01T00:00:00.000Z' })
      const award = make('legacy-award', 'awards', '中标公示', '旧项目中标结果公示')
      const tender = make('legacy-tender', 'tenders', '变更公告', '旧项目变更公告')
      const candidate = make('legacy-candidate', 'awards', '中标公示', '旧项目中标候选人公示')
      const offline = { ...award, id: 'legacy-offline', status: 'offline', hasChanges: false }
      // Simulate a database that already completed the previous six-category migration.
      connection.prepare('INSERT OR IGNORE INTO settings VALUES (?, ?)').run('schema:tender-information-v1', 'completed')
      const originals = [
        { draft: { ...award, body: '未发布的中标草稿' }, published: { ...award, hasChanges: false } },
        { draft: tender, published: { ...tender, type: '招标公告', body: '原始线上招标正文', hasChanges: false } },
        { draft: candidate, published: candidate },
        { draft: offline, published: null },
        ...['招标预公告', '项目招标', '澄清答疑', '其他公告'].map((type, index) => {
          const record = make(`six-type-${index}`, 'tenders', type, `原有${type}`)
          return { draft: record, published: record }
        }),
        { draft: make('six-candidate', 'tenders', '其他公告', '原有中标候选人公示'), published: null },
      ]
      for (const row of originals) connection.prepare('INSERT INTO records VALUES (?, ?, ?)').run(row.draft.id, JSON.stringify(row.draft), row.published ? JSON.stringify(row.published) : null)
      connection.close()
      await start()
      let items = await (await api('/admin/contents')).json()
      for (const row of originals) {
        const current = items.find(item => item.id === row.draft.id)
        assert.equal(current.category, 'tenders')
        assert.equal(current.body, row.draft.body)
        assert.equal(current.version, row.draft.version)
        assert.equal(current.updatedAt, row.draft.updatedAt)
      }
      assert.equal(items.find(item => item.id === 'legacy-award').type, '中标结果公告')
      assert.equal(items.find(item => item.id === 'legacy-tender').type, '答疑澄清')
      assert.equal(items.find(item => item.id === 'legacy-candidate').type, '评标结果公示')
      assert.equal(items.find(item => item.id === 'six-candidate').type, '评标结果公示')
      for (const [index, type] of ['招标公告', '招标公告', '答疑澄清', '招标公告'].entries()) {
        assert.equal(items.find(item => item.id === `six-type-${index}`).type, type)
        assert.equal((await portal()).find(item => item.id === `six-type-${index}`).type, type)
      }
      assert.ok(!(await portal()).some(item => item.id === 'legacy-offline'))
      assert.equal((await portal()).find(item => item.id === 'legacy-award').body, award.body)
      assert.equal((await portal()).find(item => item.id === 'legacy-tender').type, '招标公告')
      const oldList = await fetch(`${base}/awards`, { redirect: 'manual' })
      assert.equal(oldList.status, 301)
      assert.ok(decodeURIComponent(oldList.headers.get('location')).includes('中标结果公告'))
      const oldDetail = await fetch(`${base}/awards/legacy-award`, { redirect: 'manual' })
      assert.equal(oldDetail.status, 301)
      assert.ok(oldDetail.headers.get('location').includes('/tenders/legacy-award'))
      assert.equal((await fetch(`${base}/awards/legacy-award`)).status, 200)
      const oldType = await fetch(`${base}/tenders?type=${encodeURIComponent('变更公告')}`, { redirect: 'manual' })
      assert.equal(oldType.status, 301)
      assert.ok(decodeURIComponent(oldType.headers.get('location')).includes('答疑澄清'))
      for (const [old, current] of [['招标预公告', '招标公告'], ['项目招标', '招标公告'], ['澄清答疑', '答疑澄清'], ['其他公告', '招标公告']]) {
        const redirect = await fetch(`${base}/tenders?type=${encodeURIComponent(old)}&q=keep`, { redirect: 'manual' })
        assert.equal(redirect.status, 301)
        assert.ok(decodeURIComponent(redirect.headers.get('location')).includes(current))
        assert.ok(redirect.headers.get('location').includes('q=keep'))
      }
      await stop()
      const backupConnection = new DatabaseSync(join(directory, 'cms.sqlite'))
      for (const row of originals) {
        const backup = backupConnection.prepare('SELECT * FROM migration_backups WHERE migration=? AND id=?').get('schema:tender-information-v2', row.draft.id)
        assert.equal(backup.draft, JSON.stringify(row.draft))
        assert.equal(backup.published, row.published ? JSON.stringify(row.published) : null)
      }
      backupConnection.close()
      await start()
      items = await (await api('/admin/contents')).json()
      assert.equal(items.find(item => item.id === 'legacy-tender').type, '答疑澄清')
      assert.equal(items.find(item => item.id === 'legacy-tender').version, 7)
      for (const original of originals) {
        const record = items.find(item => item.id === original.draft.id)
        await api(`/admin/contents/${record.id}`, 'DELETE', { version: record.version })
      }
    })
    await t.test('并发编辑时仅接受一个版本，避免覆盖其他修改', async () => {
      const record = await (await api('/admin/contents', 'POST', payload('news'))).json()
      const responses = await Promise.all(['并发 A', '并发 B'].map(body => fetch(`${base}/api/admin/contents/${record.id}`, { method: 'PUT', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...record, body }) })))
      assert.deepEqual(responses.map(response => response.status).sort(), [200, 409])
      const current = await (await api(`/admin/contents/${record.id}`)).json()
      await api(`/admin/contents/${record.id}`, 'DELETE', { version: current.version })
    })
    await t.test('非法正文、日期、文件和未知栏目被拒绝', async () => {
      await api('/admin/contents', 'POST', { ...payload('news'), title: '' }, 400)
      await api('/admin/contents', 'POST', { ...payload('news'), date: '2026-02-30' }, 400)
      await api('/admin/contents', 'POST', payload('unknown'), 400)
      const response = await fetch(`${base}/api/admin/uploads`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream' }, body: '<svg onload="alert(1)"></svg>' })
      assert.equal(response.status, 400)
    })
    await t.test('未发布附件不可公开访问，发布、下架和删除同步控制文件访问', async () => {
      const response = await fetch(`${base}/api/admin/uploads`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent('测试.pdf') }, body: '%PDF-1.4\n%%EOF' })
      assert.equal(response.status, 200)
      const file = await response.json()
      assert.equal((await fetch(base + file.url)).status, 404)
      assert.equal((await fetch(base + file.url + '?preview=1')).status, 401)
      assert.equal((await fetch(base + file.url + '?preview=1', { headers: { Cookie: cookie } })).status, 200)
      let record = await (await api('/admin/contents', 'POST', { ...payload('tenders'), attachments: [file] })).json()
      record = await (await api(`/admin/contents/${record.id}/publish`, 'POST', { version: record.version })).json()
      assert.equal((await fetch(base + file.url)).status, 200)
      assert.ok((await (await fetch(`${base}/tenders/${record.id}`)).text()).includes('测试.pdf'))
      await api(`/admin/contents/${record.id}`, 'DELETE', { version: record.version })
      assert.equal((await fetch(base + file.url)).status, 404)
    })
    await t.test('Logo 默认隐藏、配置后显示、移除后隐藏和重启持久化', async () => {
      const initial = await (await api('/admin/settings')).json()
      assert.equal(initial.logo, '')
      assert.ok(!(await (await fetch(base)).text()).includes('src="/images/brand/engineering-logo-v1.png"'))
      const image = await readFile('apps/web/public/images/brand/engineering-logo-v1.png')
      const response = await fetch(`${base}/api/admin/uploads`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream', 'X-File-Name': 'logo.png' }, body: image })
      assert.equal(response.status, 200)
      const file = await response.json()
      assert.equal((await fetch(base + file.url)).status, 404)
      await api('/admin/settings', 'PUT', { ...initial, logo: file.url })
      assert.equal((await (await api('/public/portal')).json()).settings.logo, file.url)
      const publicImage = await fetch(base + file.url)
      assert.equal(publicImage.status, 200)
      assert.equal(publicImage.headers.get('content-type'), 'image/png')
      const html = await (await fetch(base)).text()
      assert.equal(html.split(`src="${file.url}"`).length - 1, 2)
      assert.ok(html.includes('规范信息发布 · 服务招标采购 · 促进公开透明'))
      await api('/admin/settings', 'PUT', { ...initial, logo: 'https://untrusted.example/logo.svg' }, 400)
      await api('/admin/settings', 'PUT', { ...initial, logo: '/api/media/00000000-0000-0000-0000-000000000000' }, 400)
      const pdfResponse = await fetch(`${base}/api/admin/uploads`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream' }, body: '%PDF-1.4\n%%EOF' })
      const pdf = await pdfResponse.json()
      await api('/admin/settings', 'PUT', { ...initial, logo: pdf.url }, 400)
      const { logo: _, ...legacySettings } = initial
      await api('/admin/settings', 'PUT', legacySettings)
      assert.equal((await (await api('/admin/settings')).json()).logo, file.url)
      await stop(); await start()
      assert.equal((await (await api('/public/portal')).json()).settings.logo, file.url)
      assert.equal((await fetch(base + file.url)).status, 200)
      await api('/admin/settings', 'PUT', { ...initial, logo: '' })
      assert.equal((await (await api('/public/portal')).json()).settings.logo, '')
      assert.equal((await fetch(base + file.url)).status, 404)
      assert.ok(!(await (await fetch(base)).text()).includes(`src="${file.url}"`))
      assert.ok(!(await (await fetch(base)).text()).includes('src="/images/brand/engineering-logo-v1.png"'))
    })
    await t.test('显示开关默认值、栏目与分类联动、字段隐藏、文件权限、恢复和持久化', async () => {
      const initial = await (await api('/admin/visibility')).json()
      const originalSettings = await (await api('/admin/settings')).json()
      assert.equal(initial['module.showcase'], false)
      assert.equal(initial['module.tenders'], true)
      await api('/admin/visibility', 'GET', undefined, 401, false)
      await api('/admin/visibility', 'PUT', { 'module.news': false }, 403, true, { Origin: 'https://untrusted.example' })
      await api('/admin/visibility', 'PUT', { 'module.news': 'false' }, 400)
      await api('/admin/visibility', 'PUT', { unknown: true }, 400)
      await api('/admin/contents', 'POST', payload('showcase'), 409)
      const created = []
      async function published(input) {
        let item = await (await api('/admin/contents', 'POST', input)).json()
        item = await (await api(`/admin/contents/${item.id}/publish`, 'POST', { version: item.version })).json()
        created.push(item)
        return item
      }
      const image = await readFile('apps/web/public/images/brand/engineering-logo-v1.png')
      async function upload(bytes) {
        const r = await fetch(base + '/api/admin/uploads', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream' }, body: bytes })
        assert.equal(r.status, 200)
        return r.json()
      }
      const cover = await upload(image)
      const logo = await upload(image)
      const file = await upload('%PDF-1.4\n%%EOF')
      try {
        await api('/admin/settings', 'PUT', { ...originalSettings, siteName: '独立开关企业名称', description: '独立开关页脚说明', registration: '独立开关备案信息', logo: logo.url })
        const news = await published({ ...payload('news'), title: '开关验证新闻', body: '开关验证正文', summary: '开关验证摘要', image: cover.url, attachments: [file] })
        const contact = await published({ ...payload('contact'), fields: { phone: '027-12345678', email: 'switch@example.com', address: '独立开关办公地址', hours: '独立开关办公时间' } })
        const company = await published({ ...payload('company'), fields: { name: '字段企业名称', creditCode: '字段信用代码', address: '字段注册地址', businessScope: '字段经营范围' } })
        const tender = await published({ ...payload('tenders'), title: '开关验证招标' })
        await api('/admin/visibility', 'PUT', { 'module.news': false })
        await api('/admin/visibility', 'PUT', { 'site.logo': false })
        assert.equal((await (await api('/admin/visibility')).json())['module.news'], false)
        assert.ok(!(await portal()).some(item => item.id === news.id))
        assert.equal((await fetch(base + '/news')).status, 404)
        assert.equal((await fetch(base + `/news/${news.id}`)).status, 404)
        assert.ok(!(await (await fetch(base + '/search?q=开关验证新闻')).text()).includes(news.id))
        assert.ok(!(await (await fetch(base)).text()).includes('href="/news"'))
        assert.equal((await fetch(base + cover.url)).status, 404)
        assert.equal((await fetch(base + file.url)).status, 404)
        assert.equal((await fetch(base + logo.url)).status, 404)
        await api('/admin/contents', 'POST', payload('news'), 409)
        await api(`/admin/contents/${news.id}`, 'PUT', news, 409)
        await api(`/admin/contents/${news.id}/publish`, 'POST', { version: news.version }, 409)
        await api('/admin/visibility', 'PUT', { 'module.news': true, 'site.logo': true, 'tender.招标公告': false })
        assert.equal((await fetch(base + '/tenders?type=' + encodeURIComponent('招标公告'))).status, 404)
        assert.equal((await fetch(base + `/tenders/${tender.id}`)).status, 404)
        assert.ok(!(await portal()).some(item => item.id === tender.id))
        await api('/admin/visibility', 'PUT', { 'tender.招标公告': true })
        const fieldsOff = Object.fromEntries(Object.keys(initial).filter(key => key.startsWith('content.') || key.startsWith('contact.') || key.startsWith('company.') || key.startsWith('site.')).map(key => [key, false]))
        await api('/admin/visibility', 'PUT', fieldsOff)
        let publicNews = (await portal()).find(item => item.id === news.id)
        assert.equal(publicNews.title, '')
        assert.equal(publicNews.body, '')
        assert.equal(publicNews.date, '')
        assert.equal(publicNews.image, '')
        assert.deepEqual(publicNews.attachments, [])
        assert.deepEqual((await portal()).find(item => item.id === contact.id).fields, {})
        assert.deepEqual((await portal()).find(item => item.id === company.id).fields, {})
        const publicSite = (await (await api('/public/portal')).json()).settings
        assert.ok(Object.values(publicSite).every(value => value === ''))
        assert.equal((await fetch(base + '/search?q=开关')).status, 404)
        const contactHtml = await (await fetch(base + '/contact')).text()
        assert.ok(!contactHtml.includes('027-12345678') && !contactHtml.includes('联系电话'))
        const qualificationHtml = await (await fetch(base + '/qualifications')).text()
        assert.ok(!qualificationHtml.includes('字段信用代码') && !qualificationHtml.includes('统一社会信用代码'))
        const html = await (await fetch(base)).text()
        assert.ok(!html.includes('独立开关企业名称') && !html.includes('独立开关备案信息') && !html.includes('site-search'))
        assert.equal((await fetch(base + cover.url)).status, 404)
        assert.equal((await fetch(base + file.url)).status, 404)
        assert.equal((await fetch(base + logo.url)).status, 404)
        // Disabled fields are neither required nor overwritten, even when stale clients send invalid values.
        const updated = await (await api(`/admin/contents/${contact.id}`, 'PUT', { category: 'contact', version: contact.version, fields: { email: 'invalid' } })).json()
        assert.equal(updated.fields.email, contact.fields.email)
        assert.equal(updated.body, contact.body)
        created[created.findIndex(item => item.id === contact.id)] = updated
        const empty = await published({ category: 'news' })
        assert.equal(empty.title, '')
        assert.equal((await fetch(base + `/news/${empty.id}`)).status, 200)
        await api('/admin/settings', 'PUT', {})
        assert.equal((await (await api('/admin/settings')).json()).siteName, '独立开关企业名称')
        await stop(); await start()
        assert.equal((await (await api('/admin/visibility')).json())['contact.phone'], false)
        await api('/admin/visibility', 'PUT', initial)
        publicNews = (await portal()).find(item => item.id === news.id)
        assert.equal(publicNews.body, '开关验证正文')
        assert.equal(publicNews.image, cover.url)
        assert.equal((await fetch(base + file.url)).status, 200)
        assert.equal((await fetch(base + logo.url)).status, 200)
        assert.equal((await portal()).find(item => item.id === contact.id).fields.phone, '027-12345678')
        // Home-only switches do not close the underlying columns.
        await api('/admin/visibility', 'PUT', Object.fromEntries(Object.keys(initial).filter(key => key.startsWith('home.')).map(key => [key, false])))
        const home = await (await fetch(base)).text()
        for (const css of ['headline-strip', 'news-feature', 'news-panel', 'shortcut-panel', 'trading-panel', 'policy-panel', 'company-entry', 'values-banner', 'contact-strip', 'showcase-section']) assert.ok(!home.includes(`class="${css}`), css)
        assert.equal((await fetch(base + '/news')).status, 200)
        // All content may be disabled without breaking the website or the recovery configuration API.
        await api('/admin/visibility', 'PUT', Object.fromEntries(Object.keys(initial).map(key => [key, false])))
        assert.equal((await portal()).length, 0)
        assert.equal((await fetch(base)).status, 200)
        await api('/admin/settings', 'PUT', {})
        await api('/admin/users')
        await api('/admin/visibility')
      } finally {
        await api('/admin/visibility', 'PUT', initial)
        await api('/admin/settings', 'PUT', originalSettings)
        for (const item of created) {
          const latest = await (await api(`/admin/contents/${item.id}`)).json()
          await api(`/admin/contents/${item.id}`, 'DELETE', { version: latest.version })
        }
      }
    })
    await t.test('所有栏目下架后首页仍可正常显示，且不会自动生成内容', async () => {
      const items = await (await api('/admin/contents')).json()
      for (const item of items.filter(item => item.status === 'published')) await api(`/admin/contents/${item.id}/unpublish`, 'POST', { version: item.version })
      assert.equal((await portal()).length, 0)
      const home = await fetch(base)
      assert.equal(home.status, 200)
      assert.ok((await home.text()).includes('暂无已发布'))
    })
    await t.test('网站设置持久化，重启后内容和会话仍有效', async () => {
      await api('/admin/settings', 'PUT', { siteName: '联动验证网站', description: '测试网站说明', registration: '测试备案信息' })
      assert.ok((await (await fetch(base)).text()).includes('联动验证网站'))
      await stop(); await start()
      assert.ok((await (await api('/admin/contents')).json()).some(item => item.id === persistentId))
      assert.equal((await (await api('/public/portal')).json()).settings.siteName, '联动验证网站')
      assert.equal((await portal()).length, 0)
      assert.ok((await (await api('/admin/logs')).json()).length > 0)
      await api('/auth/logout', 'POST', {})
      await api('/admin/contents', 'GET', undefined, 401)
    })
    await t.test('修改密码验证、全部会话撤销、持久化、限速与服务器重置', async () => {
      const nextPassword = randomBytes(24).toString('hex')
      const login = await api('/auth/login', 'POST', { username: 'test-admin', password }, 200, false)
      cookie = login.headers.get('set-cookie').split(';')[0]
      const second = await api('/auth/login', 'POST', { username: 'test-admin', password }, 200, false)
      const secondCookie = second.headers.get('set-cookie').split(';')[0]
      const input = { currentPassword: password, newPassword: nextPassword, confirmPassword: nextPassword }
      await api('/auth/password', 'POST', input, 401, false)
      await api('/auth/password', 'POST', input, 403, true, { Origin: 'https://untrusted.example' })
      await api('/auth/password', 'POST', { ...input, currentPassword: 'incorrect' }, 400)
      await api('/auth/session')
      await api('/auth/password', 'POST', { ...input, newPassword: 'short', confirmPassword: 'short' }, 400)
      await api('/auth/password', 'POST', { ...input, confirmPassword: 'mismatch' }, 400)
      await api('/auth/password', 'POST', { ...input, newPassword: password, confirmPassword: password }, 400)
      const change = await api('/auth/password', 'POST', input)
      assert.match(change.headers.get('set-cookie'), /Max-Age=0/)
      await api('/auth/session', 'GET', undefined, 401)
      await api('/auth/session', 'GET', undefined, 401, false, { Cookie: secondCookie })
      await api('/auth/login', 'POST', { username: 'test-admin', password }, 401, false)
      const newLogin = await api('/auth/login', 'POST', { username: 'test-admin', password: nextPassword }, 200, false)
      cookie = newLogin.headers.get('set-cookie').split(';')[0]
      const logs = await (await api('/admin/logs')).json()
      assert.ok(logs.some(log => log.action === '修改管理员密码'))
      assert.ok(!JSON.stringify(logs).includes(nextPassword))
      await stop(); await start()
      // The server still starts with the original environment password: it must not overwrite the hash.
      await api('/auth/login', 'POST', { username: 'test-admin', password }, 401, false)
      const afterRestart = await api('/auth/login', 'POST', { username: 'test-admin', password: nextPassword }, 200, false)
      cookie = afterRestart.headers.get('set-cookie').split(';')[0]
      for (let i = 0; i < 10; i++) await api('/auth/password', 'POST', { ...input, currentPassword: 'wrong' }, 400)
      await api('/auth/password', 'POST', { ...input, currentPassword: nextPassword }, 429)
      await api('/auth/session')
      await stop()
      const connection = new DatabaseSync(join(directory, 'cms.sqlite'))
      const saved = readCredential(connection)
      assert.ok(saved.password_hash.startsWith('scrypt$'))
      assert.ok(!saved.password_hash.includes(nextPassword))
      assert.ok(await verifyPassword(nextPassword, saved.password_hash))
      assert.notEqual(await hashPassword(nextPassword), saved.password_hash)
      assert.equal(await verifyPassword('wrong', saved.password_hash), false)
      assert.equal(await verifyPassword(nextPassword, 'corrupt'), false)
      const refused = spawnSync(process.execPath, ['scripts/reset-admin.mjs', '--database', join(directory, 'cms.sqlite')], { encoding: 'utf8', input: nextPassword })
      assert.equal(refused.status, 1)
      assert.match(refused.stderr, /交互式终端/)
      assert.equal(readCredential(connection).password_hash, saved.password_hash)
      const resetPassword = randomBytes(24).toString('hex')
      connection.exec('BEGIN IMMEDIATE')
      writeCredential(connection, saved.username, await hashPassword(resetPassword), '服务器重置管理员密码')
      connection.exec('COMMIT')
      connection.close()
      await start()
      await api('/auth/session', 'GET', undefined, 401)
      await api('/auth/login', 'POST', { username: 'test-admin', password: nextPassword }, 401, false)
      const resetLogin = await api('/auth/login', 'POST', { username: 'test-admin', password: resetPassword }, 200, false)
      cookie = resetLogin.headers.get('set-cookie').split(';')[0]
      assert.ok((await (await api('/admin/logs')).json()).some(log => log.action === '服务器重置管理员密码'))
      const concurrentPasswords = [randomBytes(24).toString('hex'), randomBytes(24).toString('hex')]
      const changes = await Promise.all(concurrentPasswords.map(newPassword => fetch(`${base}/api/auth/password`, {
        method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: resetPassword, newPassword, confirmPassword: newPassword }),
      })))
      assert.equal(changes.filter(response => response.status === 200).length, 1)
      assert.ok(changes.every(response => [200, 401, 409].includes(response.status)))
      const winner = changes.findIndex(response => response.status === 200)
      await api('/auth/login', 'POST', { username: 'test-admin', password: concurrentPasswords[winner] }, 200, false)
      await api('/auth/login', 'POST', { username: 'test-admin', password: concurrentPasswords[1 - winner] }, 401, false)
      primaryPassword = concurrentPasswords[winner]
    })
    await t.test('两级账号权限、独立改密、账号删除和重建隔离', async () => {
      const primary = await api('/auth/login', 'POST', { username: 'test-admin', password: primaryPassword }, 200, false)
      cookie = primary.headers.get('set-cookie').split(';')[0]
      const root = await primary.json()
      assert.equal(root.role, 'super_admin')
      assert.deepEqual(await (await api('/auth/session')).json(), root)
      await api('/admin/users', 'GET', undefined, 401, false)
      const secondPassword = randomBytes(24).toString('hex')
      const newUser = { username: 'editor-one', password: secondPassword, confirmPassword: secondPassword }
      await api('/admin/users', 'POST', { ...newUser, role: 'super_admin' }, 400)
      await api('/admin/users', 'POST', { ...newUser, password: 'short' }, 400)
      await api('/admin/users', 'POST', { ...newUser, confirmPassword: 'different' }, 400)
      await api('/admin/users', 'POST', { ...newUser, username: '../invalid' }, 400)
      await api('/admin/users', 'POST', newUser, 403, true, { Origin: 'https://untrusted.example' })
      const secondary = await (await api('/admin/users', 'POST', newUser)).json()
      assert.equal(secondary.role, 'admin')
      assert.ok(!JSON.stringify(secondary).includes('password'))
      await api('/admin/users', 'POST', { ...newUser, username: 'EDITOR-ONE' }, 409)
      await api('/admin/users', 'POST', { ...newUser, username: root.username.toUpperCase() }, 409)
      const users = await (await api('/admin/users')).json()
      assert.equal(users.length, 2)
      assert.ok(users.every(user => Object.keys(user).sort().join(',') === 'createdAt,id,role,username'))
      await api(`/admin/users/${root.id}`, 'DELETE', {}, 403)
      const secondaryLogin = await api('/auth/login', 'POST', { username: 'EDITOR-ONE', password: secondPassword }, 200, false)
      let secondaryCookie = secondaryLogin.headers.get('set-cookie').split(';')[0]
      assert.equal((await secondaryLogin.json()).role, 'admin')
      const asSecondary = { Cookie: secondaryCookie }
      await api('/admin/users', 'GET', undefined, 403, false, asSecondary)
      await api('/admin/users', 'POST', { ...newUser, username: 'illegal' }, 403, false, asSecondary)
      await api(`/admin/users/${root.id}`, 'DELETE', {}, 403, false, asSecondary)
      await api(`/admin/users/${secondary.id}`, 'DELETE', {}, 403, false, asSecondary)
      await api('/admin/settings', 'GET', undefined, 200, false, asSecondary)
      await api('/admin/media', 'GET', undefined, 200, false, asSecondary)
      let record = await (await api('/admin/contents', 'POST', { ...payload('tenders'), title: '二级管理员发布验证' }, 200, false, asSecondary)).json()
      record = await (await api(`/admin/contents/${record.id}/publish`, 'POST', { version: record.version }, 200, false, asSecondary)).json()
      assert.ok((await portal()).some(item => item.id === record.id))
      const changedPassword = randomBytes(24).toString('hex')
      await api('/auth/password', 'POST', { currentPassword: secondPassword, newPassword: changedPassword, confirmPassword: changedPassword, id: root.id, role: 'super_admin' }, 200, false, asSecondary)
      await api('/auth/session', 'GET', undefined, 401, false, asSecondary)
      await api('/auth/session') // The other administrator must stay logged in.
      await api('/auth/login', 'POST', { username: newUser.username, password: secondPassword }, 401, false)
      const relogin = await api('/auth/login', 'POST', { username: newUser.username, password: changedPassword }, 200, false)
      secondaryCookie = relogin.headers.get('set-cookie').split(';')[0]
      const anotherLogin = await api('/auth/login', 'POST', { username: newUser.username, password: changedPassword }, 200, false)
      const anotherCookie = anotherLogin.headers.get('set-cookie').split(';')[0]
      await stop(); await start()
      assert.equal((await (await api('/auth/session', 'GET', undefined, 200, false, { Cookie: secondaryCookie })).json()).role, 'admin')
      await api('/auth/session')
      await api(`/admin/users/${secondary.id}`, 'DELETE', {})
      await api('/auth/session', 'GET', undefined, 401, false, { Cookie: secondaryCookie })
      await api('/admin/contents', 'GET', undefined, 401, false, { Cookie: anotherCookie })
      await api('/auth/login', 'POST', { username: newUser.username, password: changedPassword }, 401, false)
      assert.ok((await portal()).some(item => item.id === record.id)) // Deleting an account must not delete site content.
      const recreated = await (await api('/admin/users', 'POST', newUser)).json()
      assert.notEqual(recreated.id, secondary.id)
      await api('/auth/session', 'GET', undefined, 401, false, { Cookie: secondaryCookie })
      await api(`/admin/users/${recreated.id}`, 'DELETE', {})
      await api(`/admin/contents/${record.id}`, 'DELETE', { version: record.version })
      const logs = await (await api('/admin/logs')).json()
      assert.ok(logs.some(log => log.action === '新增二级管理员' && log.title.includes(root.username)))
      assert.ok(logs.some(log => log.action === '删除二级管理员'))
      assert.ok(!JSON.stringify(logs).includes(changedPassword))
    })
  } finally { await stop(); await rm(directory, { recursive: true, force: true }) }
})

// A real old database used a singleton hash and ownerless session tokens.
test('旧单管理员升级为最高管理员，保留密码并撤销旧会话，迁移可重复执行', async () => {
  const connection = new DatabaseSync(':memory:')
  try {
    connection.exec(`CREATE TABLE sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
      CREATE TABLE audit (id TEXT PRIMARY KEY, action TEXT, title TEXT, created TEXT);
      CREATE TABLE admin_credentials (id INTEGER PRIMARY KEY, username TEXT, password_hash TEXT);`)
    const hash = await hashPassword('LegacyPassword-2026!')
    connection.prepare('INSERT INTO admin_credentials VALUES (1, ?, ?)').run('legacy-owner', hash)
    connection.prepare('INSERT INTO sessions VALUES (?, ?)').run('old-token', Date.now() + 100000)
    credentialSchema(connection)
    const user = readCredential(connection)
    assert.equal(user.role, 'super_admin')
    assert.equal(user.username, 'legacy-owner')
    assert.equal(user.password_hash, hash)
    assert.ok(await verifyPassword('LegacyPassword-2026!', user.password_hash))
    assert.equal(connection.prepare('SELECT count(*) AS n FROM sessions').get().n, 0)
    connection.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run('new-token', Date.now() + 100000, user.id)
    credentialSchema(connection)
    assert.equal(readCredential(connection).id, user.id)
    assert.equal(connection.prepare('SELECT count(*) AS n FROM sessions').get().n, 1)
    assert.equal(connection.prepare('SELECT count(*) AS n FROM admin_users').get().n, 1)
  } finally { connection.close() }
})
