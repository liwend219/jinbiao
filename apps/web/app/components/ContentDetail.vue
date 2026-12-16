<script setup lang="ts">
import { contentSections, isTenderType, tenderHref } from '@jinbiao/shared'
const { getArticles, settings, enabled } = await usePortal()
const props = defineProps<{ category: string }>()
const route = useRoute()
const article = computed(() => getArticles(props.category).find(item => item.id === String(route.params.id)))
if (!article.value) throw createError({ statusCode: 404, message: '内容不存在或尚未发布' })
const sectionTitle = computed(() => props.category === 'tenders' ? article.value?.type || '招标信息' : contentSections.find(item => item.key === props.category)?.title || '信息详情')
const related = computed(() => getArticles(props.category).filter(item => props.category !== 'tenders' || item.type === article.value?.type))
const listLink = computed(() => props.category === 'tenders' && isTenderType(article.value?.type) ? tenderHref(article.value.type) : `/${props.category}`)
const index = computed(() => related.value.findIndex(item => item.id === article.value?.id))
const previous = computed(() => related.value[index.value - 1])
const next = computed(() => related.value[index.value + 1])
useSeoMeta({ title: () => `${article.value?.title || '信息详情'} · ${settings.value.siteName}`, description: () => article.value?.summary })
</script>
<template><PageFrame :title="sectionTitle" section="content" :type="category === 'tenders' ? article?.type : undefined"><p v-if="!article" class="empty-inline">内容已下架或删除。<NuxtLink :to="listLink">返回列表</NuxtLink></p><article v-if="article" class="article-detail surface"><header class="detail-header"><span v-if="enabled('content.type') && article.type" class="type-label">{{ article.type }}</span><h1>{{ article.title || '信息详情' }}</h1><div class="article-meta"><span v-if="article.date">发布时间：<time :datetime="article.date">{{ article.date }}</time></span><span>企业信息发布</span></div></header><div v-if="article.image || article.body" class="article-body"><img v-if="article.image" :src="article.image" :alt="article.title" width="1000" height="600"><h2 v-if="article.body">{{ category === 'tenders' ? '项目信息' : '内容说明' }}</h2><p v-for="(paragraph, i) in article.paragraphs" :key="i">{{ paragraph }}</p></div><PublishedFiles :files="article.attachments" /><footer class="article-navigation"><p>上一篇：<NuxtLink v-if="previous" :to="`/${category}/${previous.id}`">{{ previous.title || '查看详情' }}</NuxtLink><span v-else>没有了</span></p><p>下一篇：<NuxtLink v-if="next" :to="`/${category}/${next.id}`">{{ next.title || '查看详情' }}</NuxtLink><span v-else>没有了</span></p><NuxtLink class="button-secondary" :to="listLink"><SiteIcon name="left" :size="15" />返回列表</NuxtLink></footer></article></PageFrame></template>
