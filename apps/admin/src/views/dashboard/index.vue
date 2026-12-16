<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { cmsSections, type CmsContent } from '@jinbiao/shared'
import { categoryEnabled } from '../../api/visibility'
import { request } from '../../api/request'
const items = ref<CmsContent[]>([])
const loading = ref(true)
const error = ref('')
const stats = computed(() => [ { title: '全部内容', count: items.value.length }, { title: '已发布', count: items.value.filter(item => item.status === 'published').length }, { title: '草稿 / 未发布修改', count: items.value.filter(item => item.status === 'draft' || item.hasChanges).length }, { title: '已下架', count: items.value.filter(item => item.status === 'offline').length } ])
onMounted(async () => { try { items.value = await request('/admin/contents') } catch (e) { error.value = (e as Error).message } finally { loading.value = false } })
</script>
<template><section><div class="page-title"><div><h1>工作台</h1><p class="muted">管理企业信息、采购公告和发布状态。</p></div><RouterLink v-if="categoryEnabled('tenders')" class="primary-button" to="/tenders/new">新增招标信息</RouterLink></div><p v-if="error" class="error-banner" role="alert">{{ error }}</p><p v-if="loading" role="status">正在加载…</p><div v-else class="stats-grid"><div v-for="stat in stats" :key="stat.title" class="admin-panel"><span class="muted">{{ stat.title }}</span><strong>{{ stat.count }}</strong></div></div><section class="admin-panel dashboard-sections"><h2>栏目管理</h2><div class="module-links"><RouterLink v-for="section in cmsSections.filter(item => categoryEnabled(item.key))" :key="section.key" :to="`/${section.key}`"><strong>{{ section.title }}</strong><span>{{ items.filter(item => item.category === section.key).length }} 条内容</span></RouterLink></div></section><el-alert title="发布后官网刷新或重新进入页面即可看到更新；保存草稿不会替换线上版本。" type="info" :closable="false" show-icon /></section></template>
