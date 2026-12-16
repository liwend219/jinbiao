<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { request, publicUrl } from '../api/request'
const route = useRoute()
const rows = ref<any[]>([])
const loading = ref(true)
const error = ref('')
onMounted(async () => { try { rows.value = await request(`/admin/${route.meta.resource}`) } catch (e) { error.value = (e as Error).message } finally { loading.value = false } })
</script>
<template><section><div class="page-title"><div><h1>{{ route.meta.title }}</h1><p class="muted">{{ route.meta.resource === 'media' ? '已上传的图片和附件；在内容编辑页上传和引用文件。' : '最近 200 条内容操作记录。' }}</p></div></div><div v-if="error" class="error-banner" role="alert">{{ error }}</div><p v-if="loading" role="status">正在加载…</p><div v-else class="admin-panel table-scroll"><table class="data-table"><thead><tr><th>{{ route.meta.resource === 'media' ? '文件名称' : '内容' }}</th><th>{{ route.meta.resource === 'media' ? '文件类型' : '操作' }}</th><th>时间</th></tr></thead><tbody><tr v-for="row in rows" :key="row.id"><td><a v-if="row.name" :href="publicUrl(`/api/media/${row.id}`, true)" target="_blank" rel="noopener">{{ row.name }}</a><span v-else>{{ row.title }}</span></td><td>{{ row.mime || row.action }}</td><td>{{ new Date(row.created).toLocaleString('zh-CN') }}</td></tr><tr v-if="!rows.length"><td colspan="3" class="table-feedback">暂无记录</td></tr></tbody></table></div></section></template>
