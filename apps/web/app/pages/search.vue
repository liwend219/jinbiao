<script setup lang="ts">
import { contentSections } from '@jinbiao/shared'
const { contents, settings, enabled } = await usePortal()
useSeoMeta({ title: () => `站内搜索 · ${settings.value.siteName}`, robots: 'noindex, nofollow' })
const route = useRoute()
const keyword = ref(String(route.query.q || ''))
const selectedCategory = ref('全部')
const page = ref(1)
const pageSize = 10
const hasQuery = computed(() => String(route.query.q || '').trim().length > 0)
const results = computed(() => hasQuery.value ? contents.value.filter(item => item.title.includes(String(route.query.q).trim()) && (selectedCategory.value === '全部' || item.category === selectedCategory.value)) : [])
const pageCount = computed(() => Math.ceil(results.value.length / pageSize))
watch(() => pageCount.value, count => { page.value = Math.min(page.value, Math.max(1, count)) })
const visibleResults = computed(() => results.value.slice((page.value - 1) * pageSize, page.value * pageSize))
watch(() => route.query.q, () => { keyword.value = String(route.query.q || ''); page.value = 1 })
watch(selectedCategory, () => { page.value = 1 })
async function search() { await navigateTo({ path: '/search', query: keyword.value.trim() ? { q: keyword.value.trim() } : {} }) }
</script>
<template><nav class="breadcrumb" aria-label="面包屑"><NuxtLink to="/">首页</NuxtLink><SiteIcon name="chevron" :size="13" /><span>站内搜索</span></nav><section class="search-page surface"><header class="page-heading"><h1>站内搜索</h1><p>查找项目公告、采购结果及企业资讯。</p></header><form class="list-search" role="search" @submit.prevent="search"><label for="search-keyword">关键词</label><input id="search-keyword" v-model="keyword" type="search" placeholder="请输入标题关键词" maxlength="100"><button class="button-primary" type="submit"><SiteIcon name="search" :size="17" />搜索</button></form><div class="scope-filters search-filters" role="group" aria-label="搜索栏目"><button type="button" :class="{ active: selectedCategory === '全部' }" :aria-pressed="selectedCategory === '全部'" @click="selectedCategory = '全部'">全部</button><button v-for="section in contentSections.filter(item => enabled(`module.${item.key}`))" :key="section.key" type="button" :class="{ active: selectedCategory === section.key }" :aria-pressed="selectedCategory === section.key" @click="selectedCategory = section.key">{{ section.title }}</button></div><div class="results-summary" role="status">{{ hasQuery ? `找到 ${results.length} 条相关信息` : '请输入关键词开始搜索' }}</div><div v-if="!results.length" class="empty-state"><SiteIcon name="search" :size="40" /><h2>{{ hasQuery ? '没有找到相关信息' : '查找你关注的信息' }}</h2><p>{{ hasQuery ? '请尝试缩短关键词，或切换其他栏目。' : '可以搜索项目名称、公告标题或资讯关键词。' }}</p></div><ArticleRows v-else :items="visibleResults" show-type /><nav v-if="pageCount > 1" class="pagination" aria-label="搜索结果分页"><button type="button" :disabled="page === 1" @click="page--">上一页</button><button v-for="p in pageCount" :key="p" type="button" :class="{ active: page === p }" :aria-current="page === p ? 'page' : undefined" @click="page = p">{{ p }}</button><button type="button" :disabled="page === pageCount" @click="page++">下一页</button></nav></section></template>
