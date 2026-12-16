<script setup lang="ts">
import { tenderTypes } from '@jinbiao/shared'
const { getArticles, enabled } = await usePortal()
const props = defineProps<{ title: string; category: string }>()
const route = useRoute()
const keyword = ref(String(route.query.q || ''))
const selectedType = ref(String(route.query.type || '全部'))
const page = ref(1)
const pageSize = 8
const types = computed(() => ['全部', ...(props.category === 'tenders' ? tenderTypes.filter(type => enabled(`tender.${type}`)) : new Set(getArticles(props.category).map(item => item.type)))])
const filtered = computed(() => getArticles(props.category).filter(item => (selectedType.value === '全部' || item.type === selectedType.value) && item.title.includes(String(route.query.q || '').trim())))
const pageCount = computed(() => Math.ceil(filtered.value.length / pageSize))
watch(() => pageCount.value, count => { page.value = Math.min(page.value, Math.max(1, count)) })
const items = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
watch(() => route.fullPath, () => { page.value = 1; keyword.value = String(route.query.q || ''); selectedType.value = String(route.query.type || '全部') })
async function filter(type = selectedType.value) { await navigateTo({ path: route.path, query: { ...(keyword.value.trim() ? { q: keyword.value.trim() } : {}), ...(type !== '全部' ? { type } : {}) } }) }
async function reset() { keyword.value = ''; selectedType.value = '全部'; await navigateTo(route.path); page.value = 1 }
</script>
<template><PageFrame :title="title" section="content" :type="category === 'tenders' && selectedType !== '全部' ? selectedType : undefined"><section class="content-list-page surface"><header class="page-heading"><h1>{{ title }}</h1><p>关注最新发布，及时获取相关信息。</p></header><form class="list-search" role="search" @submit.prevent="filter()"><label for="list-keyword">关键词</label><input id="list-keyword" v-model="keyword" type="search" placeholder="请输入标题关键词" maxlength="100"><button class="button-primary" type="submit"><SiteIcon name="search" :size="17" />查询</button><button class="button-secondary" type="button" @click="reset">重置</button></form><div v-if="types.length > 2" class="scope-filters list-filters" role="group" aria-label="公告类型"><button v-for="type in types" :key="type" type="button" :class="{ active: selectedType === type }" :aria-pressed="selectedType === type" @click="filter(type)">{{ type }}</button></div><div class="results-summary">共 <strong>{{ filtered.length }}</strong> 条信息<span>按发布时间排序</span></div><div v-if="!items.length" class="empty-state"><SiteIcon name="search" :size="40" /><h2>没有找到相关信息</h2><p>请尝试其他关键词，或清除筛选条件。</p><button type="button" class="button-secondary" @click="reset">清除筛选</button></div><div v-else-if="category === 'showcase'" class="gallery-list"><NuxtLink v-for="item in items" :key="item.id" :to="`/${category}/${item.id}`"><img v-if="item.image" :src="item.image" :alt="item.title" width="420" height="230" loading="lazy"><h2>{{ item.title || '查看详情' }}</h2><p>{{ item.summary }}</p><time v-if="item.date" :datetime="item.date">{{ item.date }}</time></NuxtLink></div><ArticleRows v-else :items="items" :show-type="category === 'tenders'" /><nav v-if="pageCount > 1" class="pagination" aria-label="列表分页"><button type="button" :disabled="page === 1" aria-label="上一页" @click="page--"><SiteIcon name="left" :size="16" /></button><button v-for="p in pageCount" :key="p" type="button" :class="{ active: page === p }" :aria-current="page === p ? 'page' : undefined" :aria-label="`第 ${p} 页`" @click="page = p">{{ p }}</button><button type="button" :disabled="page === pageCount" aria-label="下一页" @click="page++"><SiteIcon name="chevron" :size="16" /></button></nav></section></PageFrame></template>
