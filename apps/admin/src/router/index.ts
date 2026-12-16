import { createRouter, createWebHistory } from 'vue-router'
import { cmsSections, normalizeTenderType } from '@jinbiao/shared'
import { loadVisibility, categoryEnabled } from '../api/visibility'
import { checkSession, currentRole, setSession } from '../api/session'
export const managementModules = [
  ...cmsSections.map(item => ({ path: item.key, title: item.title })),
  { path: 'media', title: '媒体与附件' },
  { path: 'settings', title: '网站设置' },
  { path: 'visibility', title: '显示开关' },
  { path: 'logs', title: '操作日志' },
]
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: () => import('../views/Login.vue'), meta: { title: '管理员登录', public: true } },
    { path: '/', component: () => import('../layouts/AdminLayout.vue'), children: [
      { path: '', redirect: '/dashboard' },
      { path: 'dashboard', component: () => import('../views/dashboard/index.vue'), meta: { title: '工作台' } },
      ...cmsSections.flatMap(section => [
        { path: section.key, component: () => import('../views/content/List.vue'), meta: { title: section.title, category: section.key } },
        { path: `${section.key}/new`, component: () => import('../views/content/Editor.vue'), meta: { title: `新增${section.title}`, category: section.key } },
        { path: `${section.key}/:id/edit`, component: () => import('../views/content/Editor.vue'), meta: { title: `编辑${section.title}`, category: section.key } },
      ]),
      { path: 'media', component: () => import('../views/Resources.vue'), meta: { title: '媒体与附件', resource: 'media' } },
      { path: 'logs', component: () => import('../views/Resources.vue'), meta: { title: '操作日志', resource: 'logs' } },
      { path: 'settings', component: () => import('../views/Settings.vue'), meta: { title: '网站设置' } },
      { path: 'visibility', component: () => import('../views/Visibility.vue'), meta: { title: '显示开关' } },
      { path: 'admins', component: () => import('../views/Admins.vue'), meta: { title: '管理员管理', superOnly: true } },
      { path: 'password', component: () => import('../views/Password.vue'), meta: { title: '修改密码' } },
      { path: 'homepage', redirect: '/settings' },
      { path: 'awards', redirect: to => ({ path: '/tenders', query: { ...to.query, type: '中标结果公告' } }) },
      { path: 'awards/new', redirect: to => ({ path: '/tenders/new', query: { ...to.query, type: '中标结果公告' } }) },
      { path: 'awards/:id/edit', redirect: to => ({ path: `/tenders/${String(to.params.id)}/edit`, query: to.query }) },
    ] },
    { path: '/:pathMatch(.*)*', component: () => import('../views/NotFound.vue'), meta: { title: '页面不存在', public: true } },
  ],
})
router.beforeEach(async to => {
  const type = normalizeTenderType(to.query.type)
  if (to.path.startsWith('/tenders') && type && type !== to.query.type) return { path: to.path, query: { ...to.query, type }, replace: true }
  if (to.meta.public) return true
  if (!await checkSession()) return { path: '/login', query: { redirect: to.fullPath } }
  try { await loadVisibility() } catch { if (to.path !== '/visibility') return '/visibility' }
  if (to.meta.category && !categoryEnabled(String(to.meta.category), String(to.query.type || ''))) return '/visibility'
  if (to.meta.superOnly && currentRole.value !== 'super_admin') return '/dashboard'
  return true
})
router.afterEach(to => { document.title = `${String(to.meta.title || '管理后台')} · 内容管理后台` })
window.addEventListener('session-expired', () => {
  setSession(null)
  if (router.currentRoute.value.path !== '/login') void router.push({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } })
})
