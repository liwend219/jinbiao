import { normalizeTenderType } from '@jinbiao/shared'
export default defineNuxtRouteMiddleware(to => {
  if (to.path !== '/tenders') return
  const type = normalizeTenderType(to.query.type)
  if (type && type !== to.query.type) return navigateTo({ path: to.path, query: { ...to.query, type } }, { redirectCode: 301 })
})
