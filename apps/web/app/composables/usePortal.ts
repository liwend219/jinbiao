import { normalizeVisibility, isVisible, categoryVisible, pathVisible, type CmsContent, type PortalArticle, type SiteSettings, type Visibility } from '@jinbiao/shared'
export async function usePortal() {
  const result = await useAsyncData('cms-portal', () => $fetch<{ contents: CmsContent[]; settings: SiteSettings; visibility: Visibility }>('/api/public/portal'), { deep: false })
  const visibility = computed(() => normalizeVisibility(result.data.value?.visibility))
  const enabled = (key: string) => isVisible(visibility.value, key)
  const categoryEnabled = (category: string, type?: string) => categoryVisible(visibility.value, category, type)
  const pathEnabled = (path: string) => pathVisible(visibility.value, path)
  const contents = computed<PortalArticle[]>(() => (result.data.value?.contents || []).filter(item => categoryEnabled(item.category, item.type)).map(item => ({ ...item, paragraphs: item.body.split(/\n\s*\n/).filter(Boolean) })))
  const settings = computed(() => result.data.value?.settings || { siteName: '湖北汇远思诚工程咨询有限公司', description: '', registration: '', logo: '' })
  const getArticles = (category: string) => contents.value.filter(item => item.category === category)
  return { ...result, contents, settings, getArticles, visibility, enabled, categoryEnabled, pathEnabled }
}
