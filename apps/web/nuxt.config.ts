import { fileURLToPath } from 'node:url'
export default defineNuxtConfig({
  compatibilityDate: '2026-12-08',
  devtools: { enabled: false },
  css: ['~/assets/styles/main.css'],
  build: { transpile: ['@jinbiao/shared'] },
  alias: { '@jinbiao/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)) },
  // Bundle the shared Node helper instead of leaving a relative import in Nitro's dev output.
  nitro: {
    externals: { inline: [fileURLToPath(new URL('../../scripts/lib/admin-credentials.mjs', import.meta.url))] },
  },
  runtimeConfig: {
    cmsDatabasePath: fileURLToPath(new URL('../../data/cms.sqlite', import.meta.url)),
    adminUsername: 'admin',
    adminPassword: '',
    adminOrigins: 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173',

    public: { apiBase: '/api', siteName: '湖北汇远思诚工程咨询有限公司' },
  },
  app: {
    head: { htmlAttrs: { lang: 'zh-CN' }, title: '湖北汇远思诚工程咨询有限公司', meta: [
      { name: 'description', content: '企业资讯、招标信息与政策法规信息平台。' },
    ] },
  },
})
