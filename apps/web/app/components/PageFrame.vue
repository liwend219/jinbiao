<script setup lang="ts">
import { siteNavigation, contentSections, tenderTypes, tenderHref } from '@jinbiao/shared'
const props = defineProps<{ title: string; section?: string; type?: string }>()
const { pathEnabled, enabled } = await usePortal()
const route = useRoute()
const isTender = computed(() => route.path.startsWith('/tenders'))
const sideLinks = computed<{ path: string; title: string; type?: string }[]>(() => {
  if (props.section !== 'content') return siteNavigation.filter(item => ['/about', '/qualifications', '/contact'].includes(item.path) && pathEnabled(item.path))
  if (isTender.value) return [{ path: '/tenders', title: '全部招标信息' }, ...tenderTypes.filter(type => pathEnabled(tenderHref(type))).map(type => ({ path: tenderHref(type), title: type, type }))]
  return contentSections.filter(item => enabled(`module.${item.key}`)).map(item => ({ path: `/${item.key}`, title: item.title }))
})
function selected(item: { path: string; type?: string }) { return item.type ? props.type === item.type : item.path === '/tenders' ? !props.type : route.path.startsWith(item.path) }
</script>
<template>
  <nav class="breadcrumb" aria-label="面包屑"><NuxtLink to="/"><SiteIcon name="home" :size="15" />首页</NuxtLink><SiteIcon name="chevron" :size="13" /><template v-if="isTender && title !== '招标信息'"><NuxtLink to="/tenders">招标信息</NuxtLink><SiteIcon name="chevron" :size="13" /></template><span aria-current="page">{{ title }}</span></nav>
  <div class="inner-layout">
    <aside class="column-sidebar"><div class="column-sidebar-title">{{ isTender ? '招标信息' : section === 'content' ? '信息公开' : '关于我们' }}</div><nav aria-label="栏目导航"><NuxtLink v-for="item in sideLinks" :key="item.path" :to="item.path" active-class="" exact-active-class="" :class="{ selected: selected(item) }" :aria-current="selected(item) ? 'page' : undefined">{{ item.title }}<SiteIcon name="chevron" :size="15" /></NuxtLink></nav><div v-if="pathEnabled('/contact')" class="sidebar-help"><SiteIcon name="phone" :size="25" /><h3>需要了解更多？</h3><p>查看联系方式，获取业务咨询渠道。</p><NuxtLink to="/contact">联系我们<SiteIcon name="arrow" :size="16" /></NuxtLink></div></aside>
    <div class="inner-main"><slot /></div>
  </div>
</template>
