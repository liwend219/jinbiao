export default defineNuxtRouteMiddleware(async to => {
  const { pathEnabled } = await usePortal()
  if (!pathEnabled(to.fullPath)) throw createError({ statusCode: 404, message: '该栏目未开放' })
})
