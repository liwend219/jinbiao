<script setup lang="ts">
import { computed, ref, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { tenderTypes, isTenderType, type CmsContent } from '@jinbiao/shared'
import { enabled, categoryEnabled } from '../../api/visibility'
import { request, jsonRequest } from '../../api/request'
import { ElMessage, ElMessageBox } from 'element-plus'
const route = useRoute()
const router = useRouter()
const category = String(route.meta.category)
const records = ref<CmsContent[]>([])
const loading = ref(false)
const error = ref('')
const query = ref('')
const status = ref('all')
const page = ref(1)
const busy = ref('')
const selectedType = computed(() => isTenderType(route.query.type) ? route.query.type : '全部')
const pageTitle = computed(() => category === 'tenders' && selectedType.value !== '全部' ? `招标信息 · ${selectedType.value}` : String(route.meta.title))
watch(() => route.query.type, () => { page.value = 1 })
async function selectType(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  await router.push({ path: route.path, query: { ...route.query, type: isTenderType(value) ? value : undefined } })
}

const filtered = computed(() => records.value.filter(item => item.category === category && categoryEnabled(category, item.type) && item.title.toLowerCase().includes(query.value.trim().toLowerCase()) && (category !== 'tenders' || selectedType.value === '全部' || item.type === selectedType.value) && (status.value === 'all' || item.status === status.value)))
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / 10)))
const rows = computed(() => filtered.value.slice((page.value - 1) * 10, page.value * 10))
const labels = { draft: '草稿', published: '已发布', offline: '已下架' }
async function load() { loading.value = true; error.value = ''; try { records.value = await request<CmsContent[]>('/admin/contents'); page.value = Math.min(page.value, pages.value) } catch (e) { error.value = (e as Error).message } finally { loading.value = false } }
async function action(item: CmsContent, operation: 'publish' | 'unpublish' | 'delete') {
  try {
    await ElMessageBox.confirm(operation === 'delete' ? `确定删除“${item.title}”？已发布内容也将从官网移除，此操作无法撤销。` : operation === 'publish' ? `确定发布“${item.title}”的当前草稿？发布后官网将显示此版本。` : `确定下架“${item.title}”？官网将停止展示。`, '确认操作', { confirmButtonText: operation === 'delete' ? '确认删除' : '确认', cancelButtonText: '取消', type: 'warning' })
    busy.value = item.id
    await jsonRequest(`/admin/contents/${item.id}${operation === 'delete' ? '' : `/${operation}`}`, operation === 'delete' ? 'DELETE' : 'POST', { version: item.version })
    ElMessage.success('操作成功'); await load()
  } catch (e) { if (e !== 'cancel' && e !== 'close') ElMessage.error((e as Error).message || '操作失败') }
  finally { busy.value = '' }
}
onMounted(load)
</script>
<template><section><div class="page-title"><div><h1>{{ pageTitle }}</h1><p class="muted">保存草稿后发布，官网才会展示新内容；已发布内容可随时下架。</p></div><RouterLink class="primary-button" :to="{ path: `/${category}/new`, query: category === 'tenders' && selectedType !== '全部' ? { type: selectedType } : {} }">新增内容</RouterLink></div><div class="admin-panel"><form class="filter-bar" @submit.prevent="page = 1"><label for="content-query">标题<input id="content-query" v-model="query" type="search" placeholder="输入标题关键词" @input="page = 1"></label><label v-if="category === 'tenders'" for="tender-type-filter">信息分类<select id="tender-type-filter" :value="selectedType" @change="selectType"><option value="全部">全部分类</option><option v-for="type in tenderTypes.filter(item => enabled(`tender.${item}`))" :key="type" :value="type">{{ type }}</option></select></label><label for="content-status">状态<select id="content-status" v-model="status" @change="page = 1"><option value="all">全部状态</option><option value="draft">草稿</option><option value="published">已发布</option><option value="offline">已下架</option></select></label><button class="secondary-button" type="button" @click="load">刷新</button></form><div v-if="error" class="error-banner" role="alert">{{ error }}<button class="text-button" @click="load">重试</button></div><p v-if="loading" role="status" class="table-feedback">正在加载…</p><div v-else class="table-scroll"><table class="data-table"><thead><tr><th>标题</th><th v-if="category === 'tenders'">信息分类</th><th>状态</th><th>发布日期</th><th>排序</th><th class="actions-column">操作</th></tr></thead><tbody><tr v-for="item in rows" :key="item.id"><td><RouterLink :to="{ path: `/${category}/${item.id}/edit`, query: category === 'tenders' ? { type: item.type } : {} }">{{ item.title }}</RouterLink><small v-if="item.hasChanges && item.status === 'published'" class="pending-label">有未发布修改</small></td><td v-if="category === 'tenders'">{{ item.type }}</td><td><span class="status-tag" :class="item.status">{{ labels[item.status] }}</span></td><td>{{ item.date }}</td><td>{{ item.sort }}</td><td><div class="row-actions"><RouterLink :to="{ path: `/${category}/${item.id}/edit`, query: category === 'tenders' ? { type: item.type } : {} }">编辑</RouterLink><button type="button" :disabled="busy === item.id" @click="action(item, 'publish')">{{ item.status === 'published' ? '更新发布' : '发布' }}</button><button v-if="item.status === 'published'" type="button" :disabled="busy === item.id" @click="action(item, 'unpublish')">下架</button><button class="danger-text" type="button" :disabled="busy === item.id" @click="action(item, 'delete')">删除</button></div></td></tr><tr v-if="!rows.length"><td :colspan="category === 'tenders' ? 6 : 5" class="table-feedback">暂无内容，请新增内容或调整筛选条件。</td></tr></tbody></table></div><div class="table-pagination"><span>共 {{ filtered.length }} 条</span><button class="secondary-button" type="button" :disabled="page <= 1" @click="page--">上一页</button><span>{{ page }} / {{ pages }}</span><button class="secondary-button" type="button" :disabled="page >= pages" @click="page++">下一页</button></div></div></section></template>
