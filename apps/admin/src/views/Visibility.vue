<script setup lang="ts">
import { reactive, ref, onMounted, onBeforeUnmount, computed } from 'vue'
import { visibilityOptions, normalizeVisibility, type Visibility } from '@jinbiao/shared'
import { visibility, loadVisibility } from '../api/visibility'
import { jsonRequest } from '../api/request'
import { onBeforeRouteLeave } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
const form = reactive<Visibility>(normalizeVisibility(undefined))
const baseline = ref('')
const changed = computed(() => JSON.stringify(form) !== baseline.value)
const loading = ref(true)
const loaded = ref(false)
const saving = ref(false)
const error = ref('')
const groups = [...new Set(visibilityOptions.map(option => option.group))]
async function load() {
  loading.value = true; error.value = ''
  try { await loadVisibility(); Object.assign(form, visibility.value); baseline.value = JSON.stringify(form); loaded.value = true }
  catch (e) { error.value = (e as Error).message }
  finally { loading.value = false }
}
function preventUnload(event: BeforeUnloadEvent) { if (loaded.value && changed.value) { event.preventDefault(); event.returnValue = '' } }
onMounted(() => { void load(); window.addEventListener('beforeunload', preventUnload) })
onBeforeUnmount(() => window.removeEventListener('beforeunload', preventUnload))
onBeforeRouteLeave(async () => {
  if (!loaded.value || !changed.value) return true
  try { await ElMessageBox.confirm('开关修改尚未保存，确定离开？', '未保存的修改', { confirmButtonText: '离开', cancelButtonText: '继续设置', type: 'warning' }); return true } catch { return false }
})
async function save() {
  saving.value = true; error.value = ''
  const patch = Object.fromEntries(Object.entries(form).filter(([key, value]) => value !== JSON.parse(baseline.value)[key]))
  try {
    const result = normalizeVisibility(await jsonRequest<Visibility>('/admin/visibility', 'PUT', patch))
    visibility.value = result; Object.assign(form, result); baseline.value = JSON.stringify(form)
    ElMessage.success('显示开关已保存，官网刷新后生效')
  } catch (e) { error.value = (e as Error).message }
  finally { saving.value = false }
}
</script>
<template>
  <section>
    <div class="page-title"><div><h1>显示开关</h1><p class="muted">开启后可配置并展示；关闭后隐藏配置入口和官网内容，已保存的数据会保留。</p></div></div>
    <div v-if="error" class="error-banner" role="alert">{{ error }}<button v-if="!loaded" class="text-button" type="button" @click="load">重新加载</button></div>
    <p v-if="loading" role="status">正在加载开关…</p>
    <form v-else-if="loaded" @submit.prevent="save">
      <p class="admin-panel">栏目关闭时，关联的首页区块和详情也会隐藏。招标分类全部关闭时，招标信息入口隐藏。字段开关对所有对应内容生效，账号与权限管理不受影响。</p>
      <section v-for="group in groups" :key="group" class="admin-panel visibility-group"><h2>{{ group }}</h2><div class="visibility-grid"><label v-for="option in visibilityOptions.filter(item => item.group === group)" :key="option.key" class="visibility-option"><span><strong>{{ option.title }}</strong><small>{{ option.description }}</small></span><span class="visibility-control"><input v-model="form[option.key]" type="checkbox" role="switch" :aria-label="`${group}：${option.title}`" :disabled="saving"><span>{{ form[option.key] ? '开' : '关' }}</span></span></label></div></section>
      <div class="admin-panel visibility-save"><span class="muted">{{ changed ? '有未保存的开关修改' : '开关已保存' }}</span><button class="primary-button" type="submit" :disabled="saving || !changed">{{ saving ? '正在保存…' : '保存开关' }}</button></div>
    </form>
  </section>
</template>
