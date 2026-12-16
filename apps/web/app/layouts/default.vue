<script setup lang="ts">
const route = useRoute()
const keyword = ref('')
const menuOpen = ref(false)
watch(() => route.fullPath, () => { menuOpen.value = false })
async function search() {
  await navigateTo({ path: '/search', query: keyword.value.trim() ? { q: keyword.value.trim() } : {} })
}
const portal = await usePortal()
const { enabled, pathEnabled } = portal
const footerLinks = computed(() => [{ path: '/about', title: '公司概况' }, { path: '/qualifications', title: '公司资质' }, { path: '/policies', title: '政策法规' }, { path: '/contact', title: '联系我们' }].filter(item => pathEnabled(item.path)))
watch(() => portal.visibility.value, () => { if (!pathEnabled(route.fullPath)) void navigateTo('/') })
const siteName = computed(() => portal.settings.value.siteName)
let timer: ReturnType<typeof setInterval> | undefined
const refreshVisible = () => { if (document.visibilityState === 'visible') void portal.refresh() }
onMounted(() => {
  timer = setInterval(refreshVisible, 15000)
  window.addEventListener('focus', refreshVisible)
})
onBeforeUnmount(() => { if (timer) clearInterval(timer); window.removeEventListener('focus', refreshVisible) })
</script>
<template>
  <a class="skip-link" href="#main-content">跳转到主要内容</a>
  <header class="site-header">
    <div v-if="enabled('site.siteName') || pathEnabled('/about') || pathEnabled('/contact')" class="utility-bar"><div class="container utility-inner"><span v-if="enabled('site.siteName')">欢迎访问{{ siteName }}</span><div><NuxtLink v-if="pathEnabled('/about')" to="/about">了解我们</NuxtLink><span v-if="pathEnabled('/about') && pathEnabled('/contact')" class="utility-divider" /><NuxtLink v-if="pathEnabled('/contact')" to="/contact">联系我们</NuxtLink></div></div></div>
    <div v-if="enabled('site.siteName') || enabled('site.tagline') || enabled('site.search') || portal.settings.value.logo" class="masthead"><div class="container masthead-inner">
      <NuxtLink class="brand" to="/" :aria-label="siteName ? `${siteName}首页` : '首页'">
        <SiteLogo class="brand-logo" :source="portal.settings.value.logo" fetchpriority="high" />
        <span class="brand-copy">
          <span v-if="enabled('site.siteName')" class="brand-name"><template v-if="siteName === '湖北汇远思诚工程咨询有限公司'"><span class="brand-name-part">湖北汇远思诚</span><span class="brand-name-part">工程咨询有限公司</span></template><template v-else>{{ siteName }}</template></span>
          <span v-if="enabled('site.tagline')" class="brand-description">规范信息发布 · 服务招标采购 · 促进公开透明</span>
        </span>
      </NuxtLink>
      <form v-if="enabled('site.search')" class="site-search" role="search" @submit.prevent="search"><label class="sr-only" for="site-search">搜索公告、项目或资讯</label><input id="site-search" v-model="keyword" type="search" placeholder="搜索公告、项目或资讯" maxlength="100"><button type="submit" aria-label="搜索"><SiteIcon name="search" /></button></form>
    </div></div>
    <div class="navigation-bar"><div class="container"><button class="mobile-menu-toggle" type="button" :aria-expanded="menuOpen" aria-controls="primary-navigation" @click="menuOpen = !menuOpen"><SiteIcon :name="menuOpen ? 'close' : 'menu'" />网站导航<SiteIcon name="chevron" :size="16" /></button><SiteNavigation :mobile-open="menuOpen" @navigate="menuOpen = false" /></div></div>
  </header>
  <main id="main-content" class="container main-content" tabindex="-1"><div v-if="portal.error.value" class="portal-error-note" role="alert">内容暂时无法加载，请稍后重试。<button type="button" class="button-secondary" @click="portal.refresh()">重新加载</button></div><slot /></main>
  <footer class="site-footer">
    <div class="container footer-main">
      <div class="footer-brand">
        <div class="footer-brand-heading">
          <SiteLogo class="footer-logo" :source="portal.settings.value.logo" loading="lazy" />
          <strong v-if="enabled('site.siteName')">{{ siteName }}</strong>
        </div>
        <p v-if="enabled('site.description') && portal.settings.value.description">{{ portal.settings.value.description }}</p>
      </div>
      <div class="footer-links">
        <NuxtLink v-for="item in footerLinks" :key="item.path" :to="item.path">{{ item.title }}</NuxtLink>
      </div>
      <a class="back-top" href="#main-content"><SiteIcon name="up" :size="18" />返回顶部</a>
    </div>
    <div class="container footer-bottom">
      <span>© {{ siteName }}　版权所有</span>
      <a v-if="enabled('site.registration')" href="https://beian.miit.gov.cn" target="_blank" rel="noopener noreferrer">
        {{ portal.settings.value.registration || '鄂ICP备2026076390' }}
      </a>
    </div>
  </footer>
</template>
